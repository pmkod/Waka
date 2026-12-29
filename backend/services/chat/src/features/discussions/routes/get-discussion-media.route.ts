import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { buildMessageMediaResponse } from "@/features/messages/messages.service";
import type { Prisma } from "@/generated/prisma/client";
import { DiscussionsRoutesTag } from "../discussions.constants";
import { getActiveMembership } from "../discussions.service";
import { DiscussionIdParams } from "../discussions.validation-schemas";

const GetDiscussionMediaRequestQuery = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(30),
	cursorCreatedAt: z.string().datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

const getDiscussionMediaRouteSpecs = {
	detail: {
		summary: "Get media shared in a discussion",
		tags: [DiscussionsRoutesTag],
	},
	params: DiscussionIdParams,
	query: GetDiscussionMediaRequestQuery,
} satisfies RouteSpecs;

const getDiscussionMediaRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/chat/get-discussion-media/:discussionId",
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
			const where: Prisma.MessageMediaWhereInput = {
				message: { discussionId, deletedAt: null },
			};

			if (cursorDate && cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{ createdAt: cursorDate, id: { lt: cursorId } },
				];
			}

			const media = await prisma.messageMedia.findMany({
				where,
				select: {
					id: true,
					type: true,
					url: true,
					fileName: true,
					mimeType: true,
					position: true,
					lowQualityFileName: true,
					highQualityFileName: true,
					width: true,
					height: true,
					createdAt: true,
					message: {
						select: {
							id: true,
							senderId: true,
							content: true,
							createdAt: true,
						},
					},
				},
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: limit + 1,
			});

			const hasNextPage = media.length > limit;
			const pageMedia = hasNextPage ? media.slice(0, limit) : media;
			const lastMedia = pageMedia.at(-1);

			return {
				media: pageMedia.map((item) => ({
					...buildMessageMediaResponse(item, item.message.id),
					createdAt: item.createdAt,
					message: item.message,
				})),
				pagination: {
					limit,
					hasNextPage,
					nextCursor:
						hasNextPage && lastMedia
							? { createdAt: lastMedia.createdAt, id: lastMedia.id }
							: null,
				},
			};
		},
		getDiscussionMediaRouteSpecs,
	);

export { getDiscussionMediaRoute };
