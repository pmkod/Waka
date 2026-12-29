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
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { CommentsRoutesTag } from "../comments.constants";

const UnlikeCommentRequestParams = z.object({
	commentId: z.string(),
});

const unlikeCommentRouteSpecs = {
	detail: {
		summary: "Unlike a comment",
		tags: [CommentsRoutesTag],
	},
	params: UnlikeCommentRequestParams,
} satisfies RouteSpecs;

const unlikeCommentRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/unlike-comment/:commentId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { commentId } = params;

			const comment = await prisma.comment.findFirst({
				where: { id: commentId, exists: true, post: { exists: true } },
				select: { id: true, authorId: true, postId: true },
			});

			if (!comment) {
				throw new Exception({
					code: ExceptionCodes.comment_not_found,
					message: "Comment not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const deleted = await prisma.commentLike.deleteMany({
				where: {
					commentId,
					authorId: authenticatedUserId,
				},
			});

			if (deleted.count > 0) {
				await prisma.comment.update({
					where: { id: commentId, exists: true },
					data: {
						likesCount: {
							decrement: 1,
						},
					},
				});
				await notificationServiceClient.removeNotification({
					eventType: NotificationEventTypes.COMMENT_LIKE,
					recipientId: comment.authorId,
					initiatorId: authenticatedUserId,
					targetId: commentId,
					groupKey: NotificationGroupKeyBuilder.buildCommentLike(
						commentId,
						comment.postId,
					),
				});
			}

			const { likesCount } = await prisma.comment.findUniqueOrThrow({
				where: { id: commentId, exists: true },
				select: { likesCount: true },
			});

			return { message: "Comment unliked", likesCount };
		},
		unlikeCommentRouteSpecs,
	);

export { unlikeCommentRoute };
