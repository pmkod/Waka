import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { NotificationsRoutesTag } from "../notifications.constants";

const markNotificationsSeenRouteSpecs = {
	detail: {
		summary: "Mark all notifications as seen",
		tags: [NotificationsRoutesTag],
	},
} satisfies RouteSpecs;

const markNotificationsSeenRoute = new Elysia()
	.use(requireUserAuthentication)
	.patch(
		"/notification/mark-notifications-seen",
		async ({ authenticatedUser }) => {
			const updated = await prisma.notification.updateMany({
				where: { recipientId: authenticatedUser.id, isSeen: false },
				data: { isSeen: true },
			});
			await userServiceClient.resetUnseenNotificationCount(
				authenticatedUser.id,
			);

			return { updatedCount: updated.count };
		},
		markNotificationsSeenRouteSpecs,
	);

export { markNotificationsSeenRoute };
