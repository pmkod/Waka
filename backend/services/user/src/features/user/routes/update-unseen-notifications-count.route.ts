import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";

const UpdateUnseenNotificationsCountParams = z.object({
	userId: z.string(),
});

const UpdateUnseenNotificationsCountBody = z.object({
	delta: z.number().int(),
});

const updateUnseenNotificationsCountRouteSpecs = {
	detail: { hide: true },
	params: UpdateUnseenNotificationsCountParams,
	body: UpdateUnseenNotificationsCountBody,
} satisfies RouteSpecs;

const updateUnseenNotificationsCountRoute = new Elysia().patch(
	"/internal/user/update-unseen-notifications-count/:userId",
	async ({ params, body }) => {
		const { userId } = params;
		const { delta } = body;
		const updatedUser = await prisma.user.update({
			where: { id: userId },
			data: { unseenNotificationsCount: { increment: delta } },
			select: { unseenNotificationsCount: true },
		});

		return { user: updatedUser };
	},
	updateUnseenNotificationsCountRouteSpecs,
);

export { updateUnseenNotificationsCountRoute };
