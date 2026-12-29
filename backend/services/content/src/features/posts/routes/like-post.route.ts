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

const LikePostRequestParams = z.object({
	postId: z.string(),
});

const likePostRouteSpecs = {
	detail: {
		summary: "Like a post",
		tags: [PostsRoutesTag],
	},
	params: LikePostRequestParams,
} satisfies RouteSpecs;

const likePostRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/like-post/:postId",
		async ({ authenticatedUser, params, set }) => {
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
			let createdLike = false;
			if (!existingLike) {
				try {
					const [, updatedPost] = await prisma.$transaction([
						prisma.postLike.create({
							data: { postId, authorId: authenticatedUserId },
						}),
						prisma.post.update({
							where: { id: postId, exists: true },
							data: { likesCount: { increment: 1 } },
							select: { id: true, likesCount: true },
						}),
					]);
					postToSend = updatedPost;
					createdLike = true;
				} catch (_error) {
					postToSend = await prisma.post.findFirst({
						where: { id: postId, exists: true },
						select: { id: true, likesCount: true },
					});
				}
			}

			if (createdLike) {
				await notificationServiceClient.createNotification({
					recipientId: post.authorId,
					initiatorId: authenticatedUserId,
					eventType: NotificationEventTypes.POST_LIKE,
					targetId: postId,
					groupKey: NotificationGroupKeyBuilder.buildPostLike(postId),
				});
			}

			set.status = HttpStatus.CREATED.code;
			return { message: "Post liked", post: postToSend };
		},
		likePostRouteSpecs,
	);

export { likePostRoute };
