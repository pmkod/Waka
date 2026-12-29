import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";

const ResetUnseenNotificationCountRequestParams = z.object({
	userId: z.string(),
});

const resetUnseenNotificationCountRouteSpecs = {
	detail: { hide: true },
	params: ResetUnseenNotificationCountRequestParams,
} satisfies RouteSpecs;

const resetUnseenNotificationCountRoute = new Elysia().patch(
	"/internal/user/reset-unseen-notification-count/:userId",
	async ({ params }) => {
		const { userId } = params;
		const updatedUser = await prisma.user.update({
			where: { id: userId },
			data: { unseenNotificationsCount: 0 },
			select: { unseenNotificationsCount: true },
		});

		return { user: updatedUser };
	},
	resetUnseenNotificationCountRouteSpecs,
);

export { resetUnseenNotificationCountRoute };
