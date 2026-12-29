import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";

const GetFollowingIdsRequestParams = z.object({
	userId: z.string(),
});

const getFollowingIdsRouteSpecs = {
	detail: { hide: true },
	params: GetFollowingIdsRequestParams,
} satisfies RouteSpecs;

const getFollowingIdsRoute = new Elysia().get(
	"/internal/user/get-following-ids/:userId",
	async ({ params }) => {
		const { userId } = params;
		const follows = await prisma.follow.findMany({
			where: { followerId: userId },
			select: { followingId: true },
		});

		return { userIds: follows.map((follow) => follow.followingId) };
	},
	getFollowingIdsRouteSpecs,
);

export { getFollowingIdsRoute };
