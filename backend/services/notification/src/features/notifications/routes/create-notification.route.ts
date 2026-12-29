import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { CreateNotificationRequestBody } from "../notifications.validation-schemas";

const createNotificationRouteSpecs = {
	detail: { hide: true },
	body: CreateNotificationRequestBody,
} satisfies RouteSpecs;

const createNotificationRoute = new Elysia().post(
	"/internal/notification/create-notification",
	async ({ body, set }) => {
		if (body.recipientId === body.initiatorId) {
			return { created: false, reason: "self-notification" };
		}

		const notificationIdentityWhere = {
			recipientId: body.recipientId,
			initiatorId: body.initiatorId,
			eventType: body.eventType,
			targetId: body.targetId ?? null,
			groupKey: body.groupKey,
		};
		const existingNotification = await prisma.notification.findFirst({
			where: notificationIdentityWhere,
			select: { id: true },
		});
		if (existingNotification) {
			return { created: false, reason: "already-exists" };
		}

		const notification = await prisma.notification.create({
			data: body,
			select: { id: true },
		});

		await userServiceClient.updateUnseenNotificationsCount({
			userId: body.recipientId,
			delta: 1,
		});

		set.status = HttpStatus.CREATED.code;
		return { created: true, notificationId: notification.id };
	},
	createNotificationRouteSpecs,
);

export { createNotificationRoute };
