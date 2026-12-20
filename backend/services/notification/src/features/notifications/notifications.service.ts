import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/core/prisma/prisma.service";
import { UserServiceClient } from "@/core/service-clients/user-service.client";
import type {
	CreateNotificationInput,
	GetNotificationsQuery,
	RemoveNotificationInput,
} from "./notifications.validation-schemas";

@Injectable()
export class NotificationsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly userServiceClient: UserServiceClient,
	) {}

	async createNotification(data: CreateNotificationInput) {
		if (data.recipientId === data.initiatorId) {
			return { created: false as const, reason: "self-notification" };
		}

		const notificationIdentityWhere = {
			recipientId: data.recipientId,
			initiatorId: data.initiatorId,
			eventType: data.eventType,
			targetId: data.targetId ?? null,
			groupKey: data.groupKey,
		};

		const existingNotification = await this.prisma.notification.findFirst({
			where: notificationIdentityWhere,
			select: { id: true },
		});
		if (existingNotification) {
			return { created: false as const, reason: "already-exists" };
		}

		const notification = await this.prisma.notification.create({
			data,
			select: { id: true },
		});

		await this.userServiceClient.updateUnseenNotificationsCount({
			userId: data.recipientId,
			delta: 1,
		});

		return { created: true as const, notificationId: notification.id };
	}

	async getNotifications(
		authenticatedUserId: string,
		query: GetNotificationsQuery,
	) {
		const { limit, cursorCreatedAt, cursorId } = query;
		const cursorDate =
			cursorCreatedAt && cursorId ? new Date(cursorCreatedAt) : undefined;

		const notificationRows = await this.prisma.notification.findMany({
			where: {
				recipientId: authenticatedUserId,
				...(cursorDate && cursorId
					? {
							OR: [
								{ createdAt: { lt: cursorDate } },
								{ createdAt: cursorDate, id: { lt: cursorId } },
							],
						}
					: {}),
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: {
				id: true,
				initiatorId: true,
				eventType: true,
				targetId: true,
				groupKey: true,
				isSeen: true,
				createdAt: true,
			},
		});

		const hasNextPage = notificationRows.length > limit;
		const pageRows = hasNextPage
			? notificationRows.slice(0, limit)
			: notificationRows;
		const initiators = await this.userServiceClient.fetchActiveUsersBatch(
			pageRows.map((row) => row.initiatorId),
		);
		const lastRow = pageRows.at(-1);

		return {
			notifications: pageRows.map((row) => ({
				id: row.id,
				eventType: row.eventType,
				initiatorId: row.initiatorId,
				targetId: row.targetId,
				groupKey: row.groupKey,
				initiator:
					initiators.users.find(
						(initiator) => initiator.id === row.initiatorId,
					) ?? null,
				isSeen: row.isSeen,
				createdAt: row.createdAt,
			})),
			pagination: {
				limit,
				hasNextPage,
				nextCursor:
					hasNextPage && lastRow
						? {
								createdAt: lastRow.createdAt,
								id: lastRow.id,
							}
						: null,
			},
		};
	}

	async markNotificationsSeen(authenticatedUserId: string) {
		const updated = await this.prisma.notification.updateMany({
			where: { recipientId: authenticatedUserId, isSeen: false },
			data: { isSeen: true },
		});
		await this.userServiceClient.resetUnseenNotificationCount(
			authenticatedUserId,
		);

		return { updatedCount: updated.count };
	}

	async removeNotification(data: RemoveNotificationInput) {
		const notificationIdentityWhere = {
			recipientId: data.recipientId,
			initiatorId: data.initiatorId,
			eventType: data.eventType,
			targetId: data.targetId ?? null,
			groupKey: data.groupKey,
		};
		const notification = await this.prisma.notification.findFirst({
			where: notificationIdentityWhere,
			select: { id: true, recipientId: true, isSeen: true },
		});

		if (!notification) {
			return { removed: false };
		}

		await this.prisma.notification.delete({ where: { id: notification.id } });
		if (!notification.isSeen) {
			await this.userServiceClient.updateUnseenNotificationsCount({
				userId: notification.recipientId,
				delta: -1,
			});
		}

		return { removed: true };
	}
}
