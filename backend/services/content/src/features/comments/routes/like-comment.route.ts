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

const LikeCommentRequestParams = z.object({
	commentId: z.string(),
});

const likeCommentRouteSpecs = {
	detail: {
		summary: "Like a comment",
		tags: [CommentsRoutesTag],
	},
	params: LikeCommentRequestParams,
} satisfies RouteSpecs;

const likeCommentRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/like-comment/:commentId",
		async ({ authenticatedUser, params, set }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { commentId } = params;

			const comment = await prisma.comment.findFirst({
				where: { id: commentId, exists: true, post: { exists: true } },
				select: {
					id: true,
					authorId: true,
					postId: true,
				},
			});

			if (!comment) {
				throw new Exception({
					code: ExceptionCodes.comment_not_found,
					message: "Comment not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const existingLike = await prisma.commentLike.findUnique({
				where: {
					commentId_authorId: {
						commentId,
						authorId: authenticatedUserId,
					},
				},
				select: { commentId: true },
			});

			let createdLike = false;
			if (!existingLike) {
				try {
					await prisma.$transaction([
						prisma.commentLike.create({
							data: {
								commentId,
								authorId: authenticatedUserId,
							},
						}),
						prisma.comment.update({
							where: { id: commentId, exists: true },
							data: { likesCount: { increment: 1 } },
						}),
					]);
					createdLike = true;
				} catch (_error) {
					// A concurrent like may have created the unique row first.
				}
			}

			if (createdLike) {
				await notificationServiceClient.createNotification({
					recipientId: comment.authorId,
					initiatorId: authenticatedUserId,
					eventType: NotificationEventTypes.COMMENT_LIKE,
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

			set.status = HttpStatus.CREATED.code;
			return { message: "Comment liked", likesCount };
		},
		likeCommentRouteSpecs,
	);

export { likeCommentRoute };
