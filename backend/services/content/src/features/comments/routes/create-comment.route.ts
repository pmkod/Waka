import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import {
	NotificationEventTypes,
	NotificationGroupKeyBuilder,
	notificationServiceClient,
} from "@/core/service-clients/notification-service.client";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { CommentsRoutesTag } from "../comments.constants";

const CreateCommentRequestBody = z.object({
	postId: z.string(),
	parentCommentId: z.string().optional(),
	content: z.string().min(1).max(2000),
});

const createCommentRouteSpecs = {
	detail: {
		summary: "Add a comment to a post",
		tags: [CommentsRoutesTag],
	},
	body: CreateCommentRequestBody,
	parse: "formdata",
} satisfies RouteSpecs;

const createCommentRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/create-comment",
		async ({ authenticatedUser, body, set }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { postId, parentCommentId, content } = body;

			const post = await prisma.post.findFirst({
				where: { id: postId, exists: true },
				select: { id: true, authorId: true, text: true },
			});

			if (!post) {
				throw new Exception({
					code: ExceptionCodes.post_not_found,
					message: "Post not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			if (authenticatedUserId !== post.authorId) {
				const relationships = await userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[post.authorId],
				);
				if (
					relationships.blockedUserIds.includes(post.authorId) ||
					relationships.blockedByUserIds.includes(post.authorId)
				) {
					throw new Exception({
						code: ExceptionCodes.post_not_found,
						message: "Post not found",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
			}

			let parentComment: {
				id: string;
				authorId: string;
				postId: string;
				exists: boolean;
			} | null = null;
			if (parentCommentId) {
				parentComment = await prisma.comment.findFirst({
					where: { id: parentCommentId, postId, exists: true },
					select: {
						id: true,
						authorId: true,
						postId: true,
						exists: true,
					},
				});

				if (!parentComment) {
					throw new Exception({
						code: ExceptionCodes.parent_comment_not_found,
						message: "Parent comment not found",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
			}

			const normalizedContent = content.trim();
			const comment = await prisma.$transaction(async (tx) => {
				const createdComment = await tx.comment.create({
					data: {
						postId,
						parentId: parentComment?.id ?? null,
						authorId: authenticatedUserId,
						content: normalizedContent,
					},
					select: { id: true },
				});
				await tx.post.update({
					where: { id: postId, exists: true },
					data: { commentsCount: { increment: 1 } },
				});
				if (parentComment) {
					await tx.comment.update({
						where: { id: parentComment.id, exists: true },
						data: { repliesCount: { increment: 1 } },
					});
				}
				return createdComment;
			});

			const eventType = parentComment
				? NotificationEventTypes.COMMENT_REPLY
				: NotificationEventTypes.POST_COMMENT;
			const groupKey = parentComment
				? NotificationGroupKeyBuilder.buildCommentReply(
						parentComment.id,
						postId,
					)
				: NotificationGroupKeyBuilder.buildPostComment(postId);
			await notificationServiceClient.createNotification({
				recipientId: parentComment?.authorId ?? post.authorId,
				initiatorId: authenticatedUserId,
				eventType,
				targetId: comment.id,
				groupKey,
			});

			const commentToSend = await prisma.comment.findUniqueOrThrow({
				where: {
					id: comment.id,
				},
				select: {
					id: true,
					postId: true,
					authorId: true,
					parentId: true,
					content: true,
					likesCount: true,
					repliesCount: true,
					exists: true,
					createdAt: true,
					updatedAt: true,
				},
			});

			const { user: author } =
				await userServiceClient.fetchActiveUser(authenticatedUserId);

			set.status = HttpStatus.CREATED.code;
			return {
				message: "Comment created successfully",
				comment: {
					...commentToSend,
					isDeleted: false,
					isLikedByAuthenticatedUser: false,
					author,
				},
			};
		},
		createCommentRouteSpecs,
	);

export { createCommentRoute };
