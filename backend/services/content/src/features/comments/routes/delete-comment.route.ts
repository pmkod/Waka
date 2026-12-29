import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import {
	NotificationEventTypes,
	NotificationGroupKeyBuilder,
	notificationServiceClient,
} from "@/core/service-clients/notification-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { CommentsRoutesTag } from "../comments.constants";

const DeleteCommentRequestParams = z.object({
	id: z.string(),
});

const deleteCommentRouteSpecs = {
	detail: {
		summary: "Delete a comment",
		tags: [CommentsRoutesTag],
	},
	params: DeleteCommentRequestParams,
} satisfies RouteSpecs;

const deleteCommentRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/delete-comment/:id",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { id } = params;

			const comment = await prisma.comment.update({
				where: { id, authorId: authenticatedUserId, exists: true },
				data: { exists: false },
				select: {
					id: true,
					authorId: true,
					postId: true,
					parentId: true,
					post: { select: { authorId: true } },
					parent: { select: { authorId: true } },
				},
			});

			await prisma.post.update({
				where: { id: comment.postId, exists: true },
				data: { commentsCount: { decrement: 1 } },
			});

			const eventType = comment.parentId
				? NotificationEventTypes.COMMENT_REPLY
				: NotificationEventTypes.POST_COMMENT;
			const groupKey = comment.parentId
				? NotificationGroupKeyBuilder.buildCommentReply(
						comment.parentId,
						comment.postId,
					)
				: NotificationGroupKeyBuilder.buildPostComment(comment.postId);
			const recipientId = comment.parentId
				? comment.parent?.authorId
				: comment.post.authorId;

			if (recipientId) {
				await notificationServiceClient.removeNotification({
					recipientId,
					initiatorId: comment.authorId,
					eventType,
					targetId: comment.id,
					groupKey,
				});
			}

			return { message: "Comment deleted successfully" };
		},
		deleteCommentRouteSpecs,
	);

export { deleteCommentRoute };
