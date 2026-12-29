import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { RemoveNotificationRequestBody } from "../notifications.validation-schemas";

const removeNotificationRouteSpecs = {
	detail: { hide: true },
	body: RemoveNotificationRequestBody,
} satisfies RouteSpecs;

const removeNotificationRoute = new Elysia().post(
	"/internal/notification/remove-notification",
	async ({ body }) => {
		const notificationIdentityWhere = {
			recipientId: body.recipientId,
			initiatorId: body.initiatorId,
			eventType: body.eventType,
			targetId: body.targetId ?? null,
			groupKey: body.groupKey,
		};
		const notification = await prisma.notification.findFirst({
			where: notificationIdentityWhere,
			select: { id: true, recipientId: true, isSeen: true },
		});

		if (!notification) {
			return { removed: false };
		}

		await prisma.notification.delete({ where: { id: notification.id } });
		if (!notification.isSeen) {
			await userServiceClient.updateUnseenNotificationsCount({
				userId: notification.recipientId,
				delta: -1,
			});
		}

		return { removed: true };
	},
	removeNotificationRouteSpecs,
);

export { removeNotificationRoute };
