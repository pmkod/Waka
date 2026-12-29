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
import type { Post } from "@/generated/prisma/client";
import { PostsRoutesTag } from "../posts.constants";

const UnlikePostRequestParams = z.object({
	postId: z.string(),
});

const unlikePostRouteSpecs = {
	detail: {
		summary: "Unlike a post",
		tags: [PostsRoutesTag],
	},
	params: UnlikePostRequestParams,
} satisfies RouteSpecs;

const unlikePostRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/unlike-post/:postId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { postId } = params;

			const post = await prisma.post.findFirst({
				where: { id: postId, exists: true },
				select: { id: true, authorId: true, likesCount: true },
			});

			if (!post) {
				throw new Exception({
					code: ExceptionCodes.post_not_found,
					message: "Post not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			let postToSend: Pick<Post, "id" | "likesCount"> | null = {
				id: post.id,
				likesCount: post.likesCount,
			};
			const existingLike = await prisma.postLike.findUnique({
				where: {
					postId_authorId: { postId, authorId: authenticatedUserId },
				},
				select: { postId: true },
			});
			if (existingLike) {
				const [, updatedPost] = await prisma.$transaction([
					prisma.postLike.delete({
						where: {
							postId_authorId: { postId, authorId: authenticatedUserId },
						},
					}),
					prisma.post.update({
						where: { id: postId, exists: true },
						data: { likesCount: { decrement: 1 } },
						select: { id: true, likesCount: true },
					}),
				]);
				postToSend = updatedPost;
				await notificationServiceClient.removeNotification({
					eventType: NotificationEventTypes.POST_LIKE,
					recipientId: post.authorId,
					initiatorId: authenticatedUserId,
					targetId: postId,
					groupKey: NotificationGroupKeyBuilder.buildPostLike(postId),
				});
			}

			return { message: "Post unliked", post: postToSend };
		},
		unlikePostRouteSpecs,
	);

export { unlikePostRoute };
