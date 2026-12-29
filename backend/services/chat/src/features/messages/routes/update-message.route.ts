import { Elysia } from "elysia";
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
import type { Prisma } from "@/generated/prisma/client";
import { MessagesRoutesTag } from "../messages.constants";
import {
	buildMessageResponse,
	messageDetailsSelect,
} from "../messages.service";
import {
	MessageIdParams,
	UpdateMessageRequestBody,
} from "../messages.validation-schemas";

const updateMessageRouteSpecs = {
	detail: {
		summary: "Edit one of the authenticated user's messages",
		tags: [MessagesRoutesTag],
	},
	params: MessageIdParams,
	body: UpdateMessageRequestBody,
} satisfies RouteSpecs;

const updateMessageRoute = new Elysia()
	.use(requireUserAuthentication)
	.patch(
		"/chat/update-message/:messageId",
		async ({ authenticatedUser, params, body }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { messageId } = params;
			const { content } = body;
			const existingMessage = await prisma.message.findUnique({
				where: { id: messageId },
				select: {
					discussionId: true,
					senderId: true,
					deletedAt: true,
					content: true,
				},
			});
			if (!existingMessage) {
				throw new Exception({
					code: ExceptionCodes.message_not_found,
					message: "Message not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			await getActiveMembership(
				existingMessage.discussionId,
				authenticatedUserId,
			);
			if (existingMessage.senderId !== authenticatedUserId) {
				throw new Exception({
					code: ExceptionCodes.sender_required_to_edit_message,
					message: "Only the sender can edit this message",
					status: HttpStatus.FORBIDDEN.code,
				});
			}
			if (existingMessage.deletedAt) {
				throw new Exception({
					code: ExceptionCodes.deleted_message_edit_forbidden,
					message: "A deleted message cannot be edited",
					status: HttpStatus.CONFLICT.code,
				});
			}

			const data: Prisma.MessageUpdateInput = { content };

			if (content !== existingMessage.content) {
				data.editedAt = new Date();
			}

			const message = await prisma.message.update({
				where: { id: messageId },
				data,
				select: messageDetailsSelect,
			});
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

			return { message: buildMessageResponse(message, usersMap) };
		},
		updateMessageRouteSpecs,
	);

export { updateMessageRoute };
