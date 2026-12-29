import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { UserRoutesTag } from "../user.constants";

const SearchUsersRequestQuery = z
	.object({
		q: z.string().trim().min(1).max(100),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.string().datetime().optional(),
		limit: z.string().optional().default("5"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const searchUsersRouteSpecs = {
	detail: {
		summary: "Search users with cursor pagination",
		tags: [UserRoutesTag],
	},
	query: SearchUsersRequestQuery,
} satisfies RouteSpecs;

const searchUsersRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/user/search-users",
		async ({ authenticatedUser, query }) => {
			const search = query.q.replace(/^@/, "").trim();
			const limit = Math.min(
				Math.max(Number.parseInt(query.limit, 10) || 5, 1),
				50,
			);
			if (!search) {
				return {
					users: [],
					pagination: { nextCursor: null, hasNextPage: false, limit },
				};
			}
			const authenticatedUserId = authenticatedUser?.id;

			const blocks = authenticatedUserId
				? await prisma.block.findMany({
						where: {
							OR: [
								{ blockerId: authenticatedUserId },
								{ blockedId: authenticatedUserId },
							],
						},
						select: { blockerId: true, blockedId: true },
					})
				: [];
			const hiddenUserIds = [
				...(authenticatedUserId ? [authenticatedUserId] : []),
				...blocks.map((block) =>
					block.blockerId === authenticatedUserId
						? block.blockedId
						: block.blockerId,
				),
			];

			const cursorDate = query.cursorCreatedAt
				? new Date(query.cursorCreatedAt)
				: null;
			const hasValidCursor =
				cursorDate !== null &&
				!Number.isNaN(cursorDate.getTime()) &&
				Boolean(query.cursorId);

			const andFilters: Prisma.UserWhereInput[] = [
				{
					OR: [
						{ username: { contains: search, mode: "insensitive" } },
						{ fullName: { contains: search, mode: "insensitive" } },
					],
				},
			];

			if (hasValidCursor && query.cursorId) {
				andFilters.push({
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				});
			}

			const where: Prisma.UserWhereInput = {
				active: true,
				AND: andFilters,
			};

			if (hiddenUserIds.length > 0) {
				where.id = { notIn: hiddenUserIds };
			}

			const candidates = await prisma.user.findMany({
				where,
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: limit + 1,
				select: {
					id: true,
					username: true,
					fullName: true,
					createdAt: true,
					lowQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
				},
			});

			const hasNextPage = candidates.length > limit;
			const items = hasNextPage ? candidates.slice(0, limit) : candidates;
			const lastItem = items.at(-1);
			const followedUserIds = authenticatedUserId
				? new Set(
						(
							await prisma.follow.findMany({
								where: {
									followerId: authenticatedUserId,
									followingId: { in: items.map((user) => user.id) },
								},
								select: { followingId: true },
							})
						).map((follow) => follow.followingId),
					)
				: new Set<string>();

			return {
				users: items.map(({ createdAt, ...user }) => ({
					...user,
					isFollowedByAuthenticatedUser: followedUserIds.has(user.id),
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
		searchUsersRouteSpecs,
	);

export { searchUsersRoute };
