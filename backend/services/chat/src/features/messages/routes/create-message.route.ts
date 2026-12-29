import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import {
	type UserProfileDto,
	userServiceClient,
} from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { getActiveMembership } from "@/features/discussions/discussions.service";
import {
	MessageImageCompressionFormat,
	MessagesRoutesTag,
} from "../messages.constants";
import {
	buildMessageResponse,
	messageDetailsSelect,
} from "../messages.service";
import { CreateMessageRequestBody } from "../messages.validation-schemas";
import { compressMessageImage } from "../services/message-image-compression.service";
import {
	deleteMessageImage,
	setMessageImage,
} from "../services/message-image-storage.service";

const CreateMessageRequestParams = z.object({
	discussionId: z.string().min(1),
});

const createMessageRouteSpecs = {
	detail: {
		summary: "Send a message",
		tags: [MessagesRoutesTag],
	},
	params: CreateMessageRequestParams,
	body: CreateMessageRequestBody,
	parse: "formdata",
} satisfies RouteSpecs;

const createMessageRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/chat/create-message/:discussionId",
		async ({ authenticatedUser, params, body, set }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			const { content, images, parentMessageId } = body;
			const membership = await getActiveMembership(
				discussionId,
				authenticatedUserId,
			);
			if (membership.isBlocked) {
				throw new Exception({
					code: ExceptionCodes.discussion_blocked,
					message: "This discussion is blocked",
					status: HttpStatus.FORBIDDEN.code,
				});
			}

			if (membership.discussion.type === "PRIVATE") {
				const recipient = await prisma.discussionMember.findFirst({
					where: {
						discussionId,
						userId: { not: authenticatedUserId },
						hasLeft: false,
					},
					select: { userId: true },
				});
				if (!recipient) {
					throw new Exception({
						code: ExceptionCodes.private_discussion_recipient_missing,
						message: "The private discussion has no recipient",
						status: HttpStatus.CONFLICT.code,
					});
				}
				const [{ users }, relationships] = await Promise.all([
					userServiceClient.fetchActiveUsersBatch([recipient.userId]),
					userServiceClient.checkBlockRelationships(authenticatedUserId, [
						recipient.userId,
					]),
				]);
				const recipientUser = users.find(
					(user) => user.id === recipient.userId,
				);
				if (!recipientUser) {
					throw new Exception({
						code: ExceptionCodes.recipient_not_found,
						message: "Recipient not found",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
				if (
					relationships.blockedUserIds.includes(recipient.userId) ||
					relationships.blockedByUserIds.includes(recipient.userId)
				) {
					throw new Exception({
						code: ExceptionCodes.blocked_relationship,
						message: "Messages cannot be sent across a blocked relationship",
						status: HttpStatus.FORBIDDEN.code,
					});
				}
			}

			if (parentMessageId) {
				const parentMessage = await prisma.message.findFirst({
					where: {
						id: parentMessageId,
						discussionId,
						deletedAt: null,
					},
					select: { id: true },
				});
				if (!parentMessage) {
					throw new Exception({
						code: ExceptionCodes.parent_message_not_found,
						message: "Parent message not found in this discussion",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
			}

			const messageId = crypto.randomUUID();
			const uploadedFileNames: string[] = [];
			let message;
			try {
				const imageRecords: Array<{
					id: string;
					type: "IMAGE";
					url: null;
					fileName: string | null;
					mimeType: string;
					position: number;
					lowQualityFileName: string;
					highQualityFileName: string;
				}> = [];
				for (const [index, image] of images.entries()) {
					const compressedImage = await compressMessageImage(image, 50);
					const mediaId = crypto.randomUUID();
					const extensions: Record<string, string> = {
						"image/jpeg": "jpg",
						"image/png": "png",
						"image/webp": "webp",
					};
					const lowExtension =
						extensions[compressedImage.type] ??
						MessageImageCompressionFormat.extension;
					const highExtension = extensions[image.type] ?? "bin";
					const storagePrefix = `messages/${discussionId}/${messageId}`;
					const lowQualityFileName = `${storagePrefix}/${mediaId}_low.${lowExtension}`;
					const highQualityFileName = `${storagePrefix}/${mediaId}_high.${highExtension}`;

					for (const [file, fileName] of [
						[compressedImage, lowQualityFileName],
						[image, highQualityFileName],
					] as const) {
						uploadedFileNames.push(fileName);
						await setMessageImage({ file, fileName });
					}

					imageRecords.push({
						id: mediaId,
						type: "IMAGE" as const,
						url: null,
						fileName: image.name.slice(0, 255) || null,
						mimeType: image.type,
						position: index + 1,
						lowQualityFileName,
						highQualityFileName,
					});
				}

				message = await prisma.$transaction(async (tx) => {
					const createdMessage = await tx.message.create({
						data: {
							id: messageId,
							discussionId,
							senderId: authenticatedUserId,
							content: content || null,
							parentMessageId: parentMessageId || null,
							media: imageRecords.length ? { create: imageRecords } : undefined,
						},
						select: messageDetailsSelect,
					});
					await tx.discussion.updateMany({
						where: {
							id: discussionId,
							lastActivityAt: { lte: createdMessage.createdAt },
						},
						data: {
							isStarted: true,
							lastMessageId: createdMessage.id,
							lastActivityAt: createdMessage.createdAt,
						},
					});
					await tx.discussionMember.updateMany({
						where: {
							discussionId,
							userId: authenticatedUserId,
							hasLeft: false,
							lastReadAt: { lt: createdMessage.createdAt },
						},
						data: { lastReadAt: createdMessage.createdAt },
					});
					await tx.discussionMember.updateMany({
						where: { discussionId, hasLeft: false, isDeleted: true },
						data: { isDeleted: false },
					});
					return createdMessage;
				});
			} catch (error) {
				await Promise.allSettled(
					uploadedFileNames.map((fileName) => deleteMessageImage(fileName)),
				);
				throw error;
			}

			const userIds = [
				message.senderId,
				...(message.parentMessage ? [message.parentMessage.senderId] : []),
			];
			const [{ users }, relationships] = await Promise.all([
				userServiceClient.fetchActiveUsersBatch(userIds),
				userServiceClient.checkBlockRelationships(authenticatedUserId, userIds),
			]);
			const blockedUserIds = new Set(relationships.blockedUserIds);
			const blockedByUserIds = new Set(relationships.blockedByUserIds);
			const usersMap = new Map<string, UserProfileDto>();
			for (const user of users) {
				usersMap.set(user.id, {
					...user,
					isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
					hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
				});
			}

			set.status = HttpStatus.CREATED.code;
			return { message: buildMessageResponse(message, usersMap) };
		},
		createMessageRouteSpecs,
	);

export { createMessageRoute };
