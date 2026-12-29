import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { UserRoutesTag } from "../user.constants";

const GetFollowSuggestionsRequestQuery = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.string().datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const getFollowSuggestionsRouteSpecs = {
	detail: {
		summary: "Get follow suggestions for the authenticated user",
		tags: [UserRoutesTag],
	},
	query: GetFollowSuggestionsRequestQuery,
} satisfies RouteSpecs;

const getFollowSuggestionsRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/user/get-follow-suggestions",
		async ({ authenticatedUser, query }) => {
			const limit = Math.min(
				Math.max(Number.parseInt(query.limit, 10) || 10, 1),
				50,
			);
			const cursorDate = query.cursorCreatedAt
				? new Date(query.cursorCreatedAt)
				: null;
			const hasValidCursor =
				cursorDate !== null &&
				!Number.isNaN(cursorDate.getTime()) &&
				Boolean(query.cursorId);

			// Find user IDs that the authenticated user is already following
			const following = await prisma.follow.findMany({
				where: { followerId: authenticatedUser.id },
				select: { followingId: true },
			});
			const followingIds = following.map((f) => f.followingId);
			const blocks = await prisma.block.findMany({
				where: {
					OR: [
						{ blockerId: authenticatedUser.id },
						{ blockedId: authenticatedUser.id },
					],
				},
				select: { blockerId: true, blockedId: true },
			});
			const blockRelationshipIds = blocks.map((block) =>
				block.blockerId === authenticatedUser.id
					? block.blockedId
					: block.blockerId,
			);

			// Exclude authenticated user and already followed users
			const excludedIds = [
				authenticatedUser.id,
				...followingIds,
				...blockRelationshipIds,
			];

			const where: Prisma.UserWhereInput = {
				id: { notIn: excludedIds },
				active: true,
			};

			if (hasValidCursor && query.cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{ createdAt: cursorDate, id: { lt: query.cursorId } },
				];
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
			const usersToSend = hasNextPage ? candidates.slice(0, limit) : candidates;
			const lastUser = usersToSend.at(-1);

			const users = usersToSend.map(({ createdAt, ...user }) => ({
				...user,
				isFollowedByAuthenticatedUser: false,
			}));

			return {
				users,
				pagination: {
					nextCursor:
						hasNextPage && lastUser
							? {
									id: lastUser.id,
									createdAt: lastUser.createdAt.toISOString(),
								}
							: null,
					hasNextPage,
					limit,
				},
			};
		},
		getFollowSuggestionsRouteSpecs,
	);

export { getFollowSuggestionsRoute };
