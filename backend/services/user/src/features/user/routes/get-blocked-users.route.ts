import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { UserRoutesTag } from "../user.constants";

const GetBlockedUsersRequestQuery = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.string().datetime().optional(),
		limit: z.string().optional().default("20"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const getBlockedUsersRouteSpecs = {
	detail: {
		summary: "Get users blocked by the authenticated user",
		tags: [UserRoutesTag],
	},
	query: GetBlockedUsersRequestQuery,
} satisfies RouteSpecs;

const getBlockedUsersRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/user/get-blocked-users",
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
				query.cursorId;

			const where: Prisma.BlockWhereInput = {
				blockerId: authenticatedUser.id,
				blocked: { active: true },
			};

			if (hasValidCursor && query.cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{ createdAt: cursorDate, blockedId: { lt: query.cursorId } },
				];
			}

			const blocks = await prisma.block.findMany({
				where,
				orderBy: [{ createdAt: "desc" }, { blockedId: "desc" }],
				take: limit + 1,
				select: {
					blockedId: true,
					createdAt: true,
					blocked: {
						select: {
							id: true,
							username: true,
							fullName: true,
							bio: true,
							lowQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
							bestQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
							lowQualityCoverPictureFile: {
								select: { id: true, filename: true },
							},
							bestQualityCoverPictureFile: {
								select: { id: true, filename: true },
							},
							followersCount: true,
							followingCount: true,
							createdAt: true,
						},
					},
				},
			});

			const hasNextPage = blocks.length > limit;
			const items = hasNextPage ? blocks.slice(0, limit) : blocks;
			const lastItem = items.at(-1);
			const users = items.map((item) => item.blocked);

			return {
				users: users.map((user) => ({
					...user,
					isFollowedByAuthenticatedUser: false,
					isBlockedByAuthenticatedUser: true,
				})),
				pagination: {
					nextCursor:
						hasNextPage && lastItem
							? {
									id: lastItem.blockedId,
									createdAt: lastItem.createdAt.toISOString(),
								}
							: null,
					hasNextPage,
					limit,
				},
			};
		},
		getBlockedUsersRouteSpecs,
	);

export { getBlockedUsersRoute };
