import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { removeDuplicateStrings } from "@/core/utils/array.utils";

const GetActiveUsersBatchRequestBody = z.object({
	userIds: z.array(z.string().nonempty()),
});

const getActiveUsersBatchRouteSpecs = {
	detail: { hide: true },
	body: GetActiveUsersBatchRequestBody,
} satisfies RouteSpecs;

const getActiveUsersBatchRoute = new Elysia().post(
	"/internal/user/get-active-users-batch",
	async ({ body }) => {
		const userIds = removeDuplicateStrings(body.userIds);

		if (userIds.length === 0) {
			return { users: [] };
		}

		const users = await prisma.user.findMany({
			where: {
				id: { in: userIds },
				active: true,
			},
			select: {
				id: true,
				username: true,
				fullName: true,
				lowQualityProfilePictureFile: {
					select: { filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { filename: true },
				},
			},
		});

		return { users };
	},
	getActiveUsersBatchRouteSpecs,
);

export { getActiveUsersBatchRoute };
