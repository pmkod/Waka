import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";

const UpdatePostCountRequestParams = z.object({
	userId: z.string(),
});

const UpdatePostCountRequestBody = z.object({
	delta: z.number().int().min(-1).max(1),
});

const updatePostCountRouteSpecs = {
	detail: { hide: true },
	params: UpdatePostCountRequestParams,
	body: UpdatePostCountRequestBody,
} satisfies RouteSpecs;

const updatePostCountRoute = new Elysia().patch(
	"/internal/user/update-post-count/:userId",
	async ({ params, body }) => {
		const { userId } = params;
		const { delta } = body;
		const updatedUser = await prisma.user.update({
			where: { id: userId },
			data: { postCount: { increment: delta } },
			select: { postCount: true },
		});

		return { user: updatedUser };
	},
	updatePostCountRouteSpecs,
);

export { updatePostCountRoute };
