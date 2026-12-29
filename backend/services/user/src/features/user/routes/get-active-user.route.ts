import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";

const GetActiveUserRequestParams = z.object({
	userId: z.string().nonempty(),
});

const getActiveUserRouteSpecs = {
	detail: { hide: true },
	params: GetActiveUserRequestParams,
} satisfies RouteSpecs;

const getActiveUserRoute = new Elysia().get(
	"/internal/user/get-active-user/:userId",
	async ({ params }) => {
		const { userId } = params;
		const user = await prisma.user.findFirst({
			where: { id: userId, active: true },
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

		return { user };
	},
	getActiveUserRouteSpecs,
);

export { getActiveUserRoute };
