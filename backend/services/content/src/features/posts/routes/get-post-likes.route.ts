import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import { PostsRoutesTag } from "../posts.constants";

const GetPostLikesRequestParams = z.object({
	postId: z.string(),
});

const getPostLikesRouteSpecs = {
	detail: {
		summary: "Get likes for a post",
		tags: [PostsRoutesTag],
	},
	params: GetPostLikesRequestParams,
} satisfies RouteSpecs;

const getPostLikesRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/content/get-post-likes/:postId",
		async ({ authenticatedUser, params }) => {
			const { postId } = params;
			const authenticatedUserId = authenticatedUser?.id;
			const post = await prisma.post.findFirst({
				where: { id: postId, exists: true },
				select: { authorId: true },
			});
			if (!post) {
				return { count: 0, likes: [] };
			}
			if (authenticatedUserId && authenticatedUserId !== post.authorId) {
				const relationships = await userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[post.authorId],
				);
				if (
					relationships.blockedUserIds.includes(post.authorId) ||
					relationships.blockedByUserIds.includes(post.authorId)
				) {
					return { count: 0, likes: [] };
				}
			}

			const likes = await prisma.postLike.findMany({
				where: { postId },
				orderBy: { createdAt: "desc" },
				select: {
					authorId: true,
					createdAt: true,
				},
			});
			const count = await prisma.postLike.count({ where: { postId } });

			return {
				count,
				likes: likes.map((like) => ({ id: like.authorId, ...like })),
			};
		},
		getPostLikesRouteSpecs,
	);

export { getPostLikesRoute };
