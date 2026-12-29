import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { DiscussionsRoutesTag } from "../discussions.constants";
import {
	buildDiscussionResponses,
	discussionDetailsInclude,
} from "../discussions.service";

const GetDiscussionsRequestQuery = z.object({
	limit: z.coerce.number().int().min(1).max(50).optional().default(25),
	cursorActivityAt: z.string().datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

const getDiscussionsRouteSpecs = {
	detail: {
		summary: "Get the authenticated user's discussions",
		tags: [DiscussionsRoutesTag],
	},
	query: GetDiscussionsRequestQuery,
} satisfies RouteSpecs;

const getDiscussionsRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/chat/get-discussions",
		async ({ authenticatedUser, query }) => {
			const { limit, cursorActivityAt, cursorId } = query;
			if (Boolean(cursorActivityAt) !== Boolean(cursorId)) {
				throw new Exception({
					message: "cursorActivityAt and cursorId must be provided together",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}

			const cursorDate = cursorActivityAt ? new Date(cursorActivityAt) : null;
			const andFilters: Prisma.DiscussionWhereInput[] = [
				{
					OR: [
						{ isStarted: true },
						{ isStarted: false, creatorId: authenticatedUser.id },
					],
				},
			];

			if (cursorDate && cursorId) {
				andFilters.push({
					OR: [
						{ lastActivityAt: { lt: cursorDate } },
						{
							lastActivityAt: cursorDate,
							id: { lt: cursorId },
						},
					],
				});
			}

			const discussions = await prisma.discussion.findMany({
				where: {
					deletedAt: null,
					members: {
						some: {
							userId: authenticatedUser.id,
							hasLeft: false,
							isDeleted: false,
						},
					},
					AND: andFilters,
				},
				include: discussionDetailsInclude,
				orderBy: [{ lastActivityAt: "desc" }, { id: "desc" }],
				take: limit + 1,
			});

			const hasNextPage = discussions.length > limit;
			const pageDiscussions = hasNextPage
				? discussions.slice(0, limit)
				: discussions;
			const presentedDiscussions = await buildDiscussionResponses(
				pageDiscussions,
				authenticatedUser.id,
			);
			const lastDiscussion = pageDiscussions.at(-1);

			return {
				discussions: presentedDiscussions,
				pagination: {
					limit,
					hasNextPage,
					nextCursor:
						hasNextPage && lastDiscussion
							? {
									activityAt: lastDiscussion.lastActivityAt,
									id: lastDiscussion.id,
								}
							: null,
				},
			};
		},
		getDiscussionsRouteSpecs,
	);

export { getDiscussionsRoute };
