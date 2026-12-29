import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { SearchRoutesTag } from "../search.constants";

const GetSearchHistoryRequestQuery = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.string().datetime().optional(),
		limit: z.string().optional().default("20"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const getSearchHistoryRouteSpecs = {
	detail: {
		summary: "Get the authenticated user's recent searches",
		tags: [SearchRoutesTag],
	},
	query: GetSearchHistoryRequestQuery,
} satisfies RouteSpecs;

const getSearchHistoryRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/user/get-search-history",
		async ({ authenticatedUser, query }) => {
			const limit = Math.min(
				Math.max(Number.parseInt(query.limit, 10) || 20, 1),
				50,
			);
			const cursorDate = query.cursorCreatedAt
				? new Date(query.cursorCreatedAt)
				: null;
			const hasValidCursor =
				cursorDate !== null &&
				!Number.isNaN(cursorDate.getTime()) &&
				Boolean(query.cursorId);
			const cursorCondition: Prisma.SearchHistoryWhereInput | undefined =
				hasValidCursor
					? {
							OR: [
								{ createdAt: { lt: cursorDate } },
								{ createdAt: cursorDate, id: { lt: query.cursorId } },
							],
						}
					: undefined;

			const blocks = await prisma.block.findMany({
				where: {
					OR: [
						{ blockerId: authenticatedUser.id },
						{ blockedId: authenticatedUser.id },
					],
				},
				select: { blockerId: true, blockedId: true },
			});
			const hiddenUserIds = blocks.map((block) =>
				block.blockerId === authenticatedUser.id
					? block.blockedId
					: block.blockerId,
			);
			const conditions: Prisma.SearchHistoryWhereInput[] = [
				{
					OR: [{ searchedUserId: null }, { searchedUser: { active: true } }],
				},
			];
			if (hiddenUserIds.length > 0) {
				conditions.push({
					OR: [
						{ searchedUserId: null },
						{ searchedUserId: { notIn: hiddenUserIds } },
					],
				});
			}
			if (cursorCondition) {
				conditions.push(cursorCondition);
			}

			const results = await prisma.searchHistory.findMany({
				where: {
					searcherId: authenticatedUser.id,
					AND: conditions,
				},
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: limit + 1,
				select: {
					id: true,
					text: true,
					searchedUserId: true,
					createdAt: true,
					searchedUser: {
						select: {
							id: true,
							username: true,
							fullName: true,
							lowQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
							bestQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
						},
					},
				},
			});

			const hasNextPage = results.length > limit;
			const items = hasNextPage ? results.slice(0, limit) : results;
			const lastItem = items.at(-1);
			const searchedUserIds = items.flatMap((item) =>
				item.searchedUserId ? [item.searchedUserId] : [],
			);
			const followedUserIds = new Set(
				(
					await prisma.follow.findMany({
						where: {
							followerId: authenticatedUser.id,
							followingId: { in: searchedUserIds },
						},
						select: { followingId: true },
					})
				).map((follow) => follow.followingId),
			);

			return {
				history: items.map((item) => ({
					...item,
					createdAt: item.createdAt.toISOString(),
					searchedUser: item.searchedUser
						? {
								id: item.searchedUser.id,
								username: item.searchedUser.username,
								fullName: item.searchedUser.fullName,
								lowQualityProfilePictureFile:
									item.searchedUser.lowQualityProfilePictureFile,
								bestQualityProfilePictureFile:
									item.searchedUser.bestQualityProfilePictureFile,
								isFollowedByAuthenticatedUser: followedUserIds.has(
									item.searchedUser.id,
								),
							}
						: null,
				})),
				pagination: {
					nextCursor:
						hasNextPage && lastItem
							? {
									id: lastItem.id,
									createdAt: lastItem.createdAt.toISOString(),
								}
							: null,
					hasNextPage,
					limit,
				},
			};
		},
		getSearchHistoryRouteSpecs,
	);

export { getSearchHistoryRoute };
