import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import {
	type UserProfileDto,
	userServiceClient,
} from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { getActiveMembership } from "@/features/discussions/discussions.service";
import type { Prisma } from "@/generated/prisma/client";
import { MessagesRoutesTag } from "../messages.constants";
import {
	buildMessageResponse,
	messageDetailsSelect,
} from "../messages.service";

const GetMessagesRequestParams = z.object({
	discussionId: z.string().min(1),
});

const GetMessagesRequestQuery = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(30),
	cursorCreatedAt: z.string().datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

const getMessagesRouteSpecs = {
	detail: {
		summary: "Get a discussion's messages, newest first",
		tags: [MessagesRoutesTag],
	},
	params: GetMessagesRequestParams,
	query: GetMessagesRequestQuery,
} satisfies RouteSpecs;

const getMessagesRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/chat/get-messages/:discussionId",
		async ({ authenticatedUser, params, query }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			const { limit, cursorCreatedAt, cursorId } = query;
			await getActiveMembership(discussionId, authenticatedUserId);

			if (Boolean(cursorCreatedAt) !== Boolean(cursorId)) {
				throw new Exception({
					message: "cursorCreatedAt and cursorId must be provided together",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}

			const cursorDate = cursorCreatedAt ? new Date(cursorCreatedAt) : null;
			const where: Prisma.MessageWhereInput = { discussionId };

			if (cursorDate && cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{ createdAt: cursorDate, id: { lt: cursorId } },
				];
			}

			const messages = await prisma.message.findMany({
				where,
				select: messageDetailsSelect,
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: limit + 1,
			});

			const hasNextPage = messages.length > limit;
			const pageMessages = hasNextPage ? messages.slice(0, limit) : messages;
			const userIds = Array.from(
				new Set(
					pageMessages.flatMap((message) => [
						message.senderId,
						...(message.parentMessage ? [message.parentMessage.senderId] : []),
					]),
				),
			);
			const usersMap = new Map<string, UserProfileDto>();
			if (userIds.length > 0) {
				const [{ users }, relationships] = await Promise.all([
					userServiceClient.fetchActiveUsersBatch(userIds),
					userServiceClient.checkBlockRelationships(
						authenticatedUserId,
						userIds,
					),
				]);
				const blockedUserIds = new Set(relationships.blockedUserIds);
				const blockedByUserIds = new Set(relationships.blockedByUserIds);

				for (const user of users) {
					usersMap.set(user.id, {
						...user,
						isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
						hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
					});
				}
			}
			const lastMessage = pageMessages.at(-1);

			return {
				messages: pageMessages.map((message) =>
					buildMessageResponse(message, usersMap),
				),
				pagination: {
					limit,
					hasNextPage,
					nextCursor:
						hasNextPage && lastMessage
							? {
									createdAt: lastMessage.createdAt,
									id: lastMessage.id,
								}
							: null,
				},
			};
		},
		getMessagesRouteSpecs,
	);

export { getMessagesRoute };
