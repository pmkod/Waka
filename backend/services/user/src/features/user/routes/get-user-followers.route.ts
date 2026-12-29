import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { UserRoutesTag } from "../user.constants";

const GetUserFollowersRequestParams = z.object({
	userId: z.string(),
});

const GetUserFollowersRequestQuery = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.string().datetime().optional(),
		limit: z.coerce.number().positive().optional().default(20),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

const getUserFollowersRouteSpecs = {
	detail: {
		summary: "Get a user's followers with cursor pagination",
		tags: [UserRoutesTag],
	},
	params: GetUserFollowersRequestParams,
	query: GetUserFollowersRequestQuery,
} satisfies RouteSpecs;

const getUserFollowersRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/user/get-user-followers/:userId",
		async ({ authenticatedUser, params, query }) => {
			const { userId } = params;
			const limit = query.limit;

			const userExists = await prisma.user.findFirst({
				where: { id: userId, active: true },
				select: { id: true },
			});

			if (!userExists) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const authenticatedUserId = authenticatedUser?.id;

			const cursorDate = query.cursorCreatedAt
				? new Date(query.cursorCreatedAt)
				: null;
			const hasValidCursor =
				cursorDate !== null &&
				!Number.isNaN(cursorDate.getTime()) &&
				query.cursorId;

			const where: Prisma.FollowWhereInput = { followingId: userId };

			if (hasValidCursor && query.cursorId) {
				where.OR = [
					{ createdAt: { lt: cursorDate } },
					{
						createdAt: cursorDate,
						followerId: { lt: query.cursorId },
					},
				];
			}

			const connections = await prisma.follow.findMany({
				where,
				orderBy: [{ createdAt: "desc" }, { followerId: "desc" }],
				take: limit + 1,
				select: {
					followerId: true,
					createdAt: true,
					follower: {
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
							createdAt: true,
						},
					},
				},
			});

			const hasNextPage = connections.length > limit;
			const items = hasNextPage ? connections.slice(0, limit) : connections;
			const lastItem = items.at(-1);
			const listedUserIds = items.map((connection) => connection.follower.id);
			const users = items.map((connection) => connection.follower);

			const idsOfUsersAuthenticatedUserFollow: string[] = [];

			if (authenticatedUserId && listedUserIds.length > 0) {
				const follows = await prisma.follow.findMany({
					where: {
						followerId: authenticatedUserId,
						followingId: { in: listedUserIds },
					},
					select: { followingId: true },
				});
				idsOfUsersAuthenticatedUserFollow.push(
					...follows.map((follow) => follow.followingId),
				);
			}

			const usersToSend = users.map((user) => ({
				...user,
				isFollowedByAuthenticatedUser:
					idsOfUsersAuthenticatedUserFollow.includes(user.id),
			}));

			return {
				users: usersToSend,
				pagination: {
					nextCursor:
						hasNextPage && lastItem
							? {
									id: lastItem.followerId,
									createdAt: lastItem.createdAt.toISOString(),
								}
							: null,
					hasNextPage,
					limit,
				},
			};
		},
		getUserFollowersRouteSpecs,
	);

export { getUserFollowersRoute };
