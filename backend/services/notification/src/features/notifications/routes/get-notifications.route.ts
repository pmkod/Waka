import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { NotificationsRoutesTag } from "../notifications.constants";

const GetNotificationsRequestQuery = z
	.object({
		limit: z.coerce.number().int().min(1).max(50).optional().default(25),
		cursorCreatedAt: z.string().datetime().optional(),
		cursorId: z.string().min(1).optional(),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const getNotificationsRouteSpecs = {
	detail: {
		summary: "Get notifications with cursor pagination",
		tags: [NotificationsRoutesTag],
	},
	query: GetNotificationsRequestQuery,
} satisfies RouteSpecs;

const getNotificationsRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/notification/get-notifications",
		async ({ authenticatedUser, query }) => {
			const { limit, cursorCreatedAt, cursorId } = query;
			const cursorDate =
				cursorCreatedAt && cursorId ? new Date(cursorCreatedAt) : undefined;

			const where: Prisma.NotificationWhereInput = {
				recipientId: authenticatedUser.id,
			};

			if (cursorDate && cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{ createdAt: cursorDate, id: { lt: cursorId } },
				];
			}

			const notificationRows = await prisma.notification.findMany({
				where,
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
			const initiators = await userServiceClient.fetchActiveUsersBatch(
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
		},
		getNotificationsRouteSpecs,
	);

export { getNotificationsRoute };
