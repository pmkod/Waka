import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { PostsRoutesTag } from "../posts.constants";

const DeletePostRequestParams = z.object({
	postId: z.string(),
});

const deletePostRouteSpecs = {
	detail: {
		summary: "Delete a post",
		tags: [PostsRoutesTag],
	},
	params: DeletePostRequestParams,
} satisfies RouteSpecs;

const deletePostRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/delete-post/:postId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { postId } = params;

			await prisma.post.update({
				where: { id: postId, authorId: authenticatedUserId, exists: true },
				data: { exists: false },
			});

			await userServiceClient.updatePostCount({
				userId: authenticatedUserId,
				delta: -1,
			});

			return { message: "Post deleted successfully" };
		},
		deletePostRouteSpecs,
	);

export { deletePostRoute };
