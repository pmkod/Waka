import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { HttpStatus, Injectable, StreamableFile } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";
import {
	type UserProfileDto,
	UserServiceClient,
} from "@/core/service-clients/user-service.client";
import { DiscussionsService } from "@/features/discussions/discussions.service";
import { MessageImageCompressionFormat } from "./messages.constants";
import {
	buildMessageMediaResponse,
	buildMessageResponse,
	type MessageDetails,
	type MessageMediaDetails,
	messageDetailsSelect,
} from "./messages.presenter";
import {
	type CreateMessageBody,
	type GetMessageImageParams,
	type GetMessagesQuery,
	type UpdateMessageInput,
	type UploadedMessageImages,
	UploadedMessageImagesSchema,
} from "./messages.validation-schemas";
import { MessageImageCompressionService } from "./services/message-image-compression.service";
import { MessageImageStorageService } from "./services/message-image-storage.service";

export { buildMessageMediaResponse, buildMessageResponse, messageDetailsSelect };
export type { MessageDetails, MessageMediaDetails };

@Injectable()
export class MessagesService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly discussionsService: DiscussionsService,
		private readonly userServiceClient: UserServiceClient,
		private readonly messageImageCompressionService: MessageImageCompressionService,
		private readonly messageImageStorageService: MessageImageStorageService,
	) {}

	private async buildUsersMap(
		authenticatedUserId: string,
		userIds: string[],
	): Promise<Map<string, UserProfileDto>> {
		const uniqueUserIds = Array.from(new Set(userIds));
		const usersMap = new Map<string, UserProfileDto>();
		if (uniqueUserIds.length === 0) {
			return usersMap;
		}

		const [{ users }, relationships] = await Promise.all([
			this.userServiceClient.fetchActiveUsersBatch(uniqueUserIds),
			this.userServiceClient.checkBlockRelationships(
				authenticatedUserId,
				uniqueUserIds,
			),
		]);
		const blockedUserIds = new Set(relationships.blockedUserIds);
		const blockedByUserIds = new Set(relationships.blockedByUserIds);

		for (const user of users) {
			usersMap.set(user.id, {
				...user,
				isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
				hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
			});
		}

		return usersMap;
	}

	async getMessages(
		authenticatedUserId: string,
		discussionId: string,
		query: GetMessagesQuery,
	) {
		const { limit, cursorCreatedAt, cursorId } = query;
		await this.discussionsService.getActiveMembership(
			discussionId,
			authenticatedUserId,
		);

		if (Boolean(cursorCreatedAt) !== Boolean(cursorId)) {
			throw new AppException({
				message: "cursorCreatedAt and cursorId must be provided together",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const cursorDate = cursorCreatedAt ? new Date(cursorCreatedAt) : null;
		const messages = await this.prisma.message.findMany({
			where: {
				discussionId,
				...(cursorDate && cursorId
					? {
							OR: [
								{ createdAt: { lt: cursorDate } },
								{ createdAt: cursorDate, id: { lt: cursorId } },
							],
						}
					: {}),
			},
			select: messageDetailsSelect,
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
		});

		const hasNextPage = messages.length > limit;
		const pageMessages = hasNextPage ? messages.slice(0, limit) : messages;
		const userIds = pageMessages.flatMap((message) => [
			message.senderId,
			...(message.parentMessage ? [message.parentMessage.senderId] : []),
		]);
		const usersMap = await this.buildUsersMap(authenticatedUserId, userIds);
		const lastMessage = pageMessages.at(-1);

		return {
			messages: pageMessages.map((message) =>
				buildMessageResponse(message, usersMap),
			),
			pagination: {
				limit,
				hasNextPage,
				nextCursor:
					hasNextPage && lastMessage
						? {
								createdAt: lastMessage.createdAt,
								id: lastMessage.id,
							}
						: null,
			},
		};
	}

	async getMessageImage(
		authenticatedUserId: string,
		params: GetMessageImageParams,
	): Promise<{ streamableFile: StreamableFile; mimeType: string }> {
		const { messageId, imageId, quality } = params;
		const image = await this.prisma.messageMedia.findFirst({
			where: {
				id: imageId,
				messageId,
				type: "IMAGE",
				message: { deletedAt: null },
			},
			select: {
				mimeType: true,
				lowQualityFileName: true,
				highQualityFileName: true,
				message: { select: { discussionId: true } },
			},
		});

		if (!image) {
			throw new AppException({
				message: "Message image not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		await this.discussionsService.getActiveMembership(
			image.message.discussionId,
			authenticatedUserId,
		);

		const fileName =
			quality === "low"
				? image.lowQualityFileName
				: image.highQualityFileName;
		if (!fileName) {
			throw new AppException({
				message: "Requested message image quality not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const s3File = this.messageImageStorageService.getMessageImage(fileName);
		if (!(await s3File.exists())) {
			throw new AppException({
				message: "Message image file not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const extension = fileName.split(".").pop()?.toLowerCase();
		const mimeType =
			quality === "low" && extension === "webp"
				? "image/webp"
				: image.mimeType || s3File.type || "application/octet-stream";

		const nodeStream = Readable.fromWeb(
			s3File.stream() as unknown as WebReadableStream,
		);

		return {
			streamableFile: new StreamableFile(nodeStream, { type: mimeType }),
			mimeType,
		};
	}

	async createMessage(
		authenticatedUserId: string,
		discussionId: string,
		body: CreateMessageBody,
		rawFiles: Express.Multer.File[] = [],
	) {
		const parsedImages = UploadedMessageImagesSchema.safeParse(rawFiles);
		if (!parsedImages.success) {
			const message = parsedImages.error.issues
				.map((issue) => issue.message)
				.join("; ");
			throw new AppException({
				code: ExceptionCodes.validation_error,
				message,
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const images: UploadedMessageImages = parsedImages.data;
		const { content, parentMessageId } = body;

		if (!content && images.length === 0) {
			throw new AppException({
				code: ExceptionCodes.validation_error,
				message: "A message must contain text or at least one image",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const membership = await this.discussionsService.getActiveMembership(
			discussionId,
			authenticatedUserId,
		);
		if (membership.isBlocked) {
			throw new AppException({
				code: ExceptionCodes.discussion_blocked,
				message: "This discussion is blocked",
				status: HttpStatus.FORBIDDEN,
			});
		}

		if (membership.discussion.type === "PRIVATE") {
			const recipient = await this.prisma.discussionMember.findFirst({
				where: {
					discussionId,
					userId: { not: authenticatedUserId },
					hasLeft: false,
				},
				select: { userId: true },
			});
			if (!recipient) {
				throw new AppException({
					code: ExceptionCodes.private_discussion_recipient_missing,
					message: "The private discussion has no recipient",
					status: HttpStatus.CONFLICT,
				});
			}
			const [{ users }, relationships] = await Promise.all([
				this.userServiceClient.fetchActiveUsersBatch([recipient.userId]),
				this.userServiceClient.checkBlockRelationships(authenticatedUserId, [
					recipient.userId,
				]),
			]);
			const recipientUser = users.find((user) => user.id === recipient.userId);
			if (!recipientUser) {
				throw new AppException({
					code: ExceptionCodes.recipient_not_found,
					message: "Recipient not found",
					status: HttpStatus.NOT_FOUND,
				});
			}
			if (
				relationships.blockedUserIds.includes(recipient.userId) ||
				relationships.blockedByUserIds.includes(recipient.userId)
			) {
				throw new AppException({
					code: ExceptionCodes.blocked_relationship,
					message: "Messages cannot be sent across a blocked relationship",
					status: HttpStatus.FORBIDDEN,
				});
			}
		}

		if (parentMessageId) {
			const parentMessage = await this.prisma.message.findFirst({
				where: {
					id: parentMessageId,
					discussionId,
					deletedAt: null,
				},
				select: { id: true },
			});
			if (!parentMessage) {
				throw new AppException({
					code: ExceptionCodes.parent_message_not_found,
					message: "Parent message not found in this discussion",
					status: HttpStatus.NOT_FOUND,
				});
			}
		}

		const messageId = crypto.randomUUID();
		const uploadedFileNames: string[] = [];
		let message: MessageDetails;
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
				const compressedImage =
					await this.messageImageCompressionService.compressMessageImage(
						image.buffer,
						image.mimetype,
						50,
					);
				const mediaId = crypto.randomUUID();
				const extensions: Record<string, string> = {
					"image/jpeg": "jpg",
					"image/png": "png",
					"image/webp": "webp",
				};
				const lowExtension =
					extensions[compressedImage.mimeType] ??
					MessageImageCompressionFormat.extension;
				const highExtension = extensions[image.mimetype] ?? "bin";
				const storagePrefix = `messages/${discussionId}/${messageId}`;
				const lowQualityFileName = `${storagePrefix}/${mediaId}_low.${lowExtension}`;
				const highQualityFileName = `${storagePrefix}/${mediaId}_high.${highExtension}`;

				for (const [fileBuffer, fileName] of [
					[compressedImage.buffer, lowQualityFileName],
					[image.buffer, highQualityFileName],
				] as const) {
					uploadedFileNames.push(fileName);
					await this.messageImageStorageService.setMessageImage({
						file: fileBuffer,
						fileName,
					});
				}

				imageRecords.push({
					id: mediaId,
					type: "IMAGE" as const,
					url: null,
					fileName: image.originalname.slice(0, 255) || null,
					mimeType: image.mimetype,
					position: index + 1,
					lowQualityFileName,
					highQualityFileName,
				});
			}

			message = await this.prisma.$transaction(async (tx) => {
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
				uploadedFileNames.map((fileName) =>
					this.messageImageStorageService.deleteMessageImage(fileName),
				),
			);
			throw error;
		}

		const userIds = [
			message.senderId,
			...(message.parentMessage ? [message.parentMessage.senderId] : []),
		];
		const usersMap = await this.buildUsersMap(authenticatedUserId, userIds);

		return { message: buildMessageResponse(message, usersMap) };
	}

	async updateMessage(
		authenticatedUserId: string,
		messageId: string,
		body: UpdateMessageInput,
	) {
		const { content } = body;
		const existingMessage = await this.prisma.message.findUnique({
			where: { id: messageId },
			select: {
				discussionId: true,
				senderId: true,
				deletedAt: true,
				content: true,
			},
		});
		if (!existingMessage) {
			throw new AppException({
				code: ExceptionCodes.message_not_found,
				message: "Message not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		await this.discussionsService.getActiveMembership(
			existingMessage.discussionId,
			authenticatedUserId,
		);
		if (existingMessage.senderId !== authenticatedUserId) {
			throw new AppException({
				code: ExceptionCodes.sender_required_to_edit_message,
				message: "Only the sender can edit this message",
				status: HttpStatus.FORBIDDEN,
			});
		}
		if (existingMessage.deletedAt) {
			throw new AppException({
				code: ExceptionCodes.deleted_message_edit_forbidden,
				message: "A deleted message cannot be edited",
				status: HttpStatus.CONFLICT,
			});
		}

		const message = await this.prisma.message.update({
			where: { id: messageId },
			data: {
				content,
				...(content !== existingMessage.content
					? { editedAt: new Date() }
					: {}),
			},
			select: messageDetailsSelect,
		});
		const userIds = [
			message.senderId,
			...(message.parentMessage ? [message.parentMessage.senderId] : []),
		];
		const usersMap = await this.buildUsersMap(authenticatedUserId, userIds);
		return { message: buildMessageResponse(message, usersMap) };
	}

	async deleteMessage(authenticatedUserId: string, messageId: string) {
		const message = await this.prisma.message.findUnique({
			where: { id: messageId },
			select: { discussionId: true, senderId: true, deletedAt: true },
		});
		if (!message) {
			throw new AppException({
				code: ExceptionCodes.message_not_found,
				message: "Message not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		await this.discussionsService.getActiveMembership(
			message.discussionId,
			authenticatedUserId,
		);
		if (message.senderId !== authenticatedUserId) {
			throw new AppException({
				code: ExceptionCodes.sender_required_to_delete_message,
				message: "Only the sender can delete this message",
				status: HttpStatus.FORBIDDEN,
			});
		}
		if (!message.deletedAt) {
			await this.prisma.message.update({
				where: { id: messageId },
				data: { content: "", deletedAt: new Date() },
			});
		}

		return {
			message: message.deletedAt
				? "Message already deleted"
				: "Message deleted successfully",
			alreadyDeleted: Boolean(message.deletedAt),
		};
	}
}
