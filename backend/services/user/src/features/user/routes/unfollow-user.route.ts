import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import {
	NotificationEventTypes,
	NotificationGroupKeyBuilder,
	notificationServiceClient,
} from "@/core/service-clients/notification-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { UserRoutesTag } from "../user.constants";

const UnfollowUserRequestParams = z.object({
	id: z.string(),
});

const unfollowUserRouteSpecs = {
	detail: {
		summary: "Unfollow a user",
		tags: [UserRoutesTag],
	},
	params: UnfollowUserRequestParams,
} satisfies RouteSpecs;

const unfollowUserRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/user/unfollow-user/:id",
		async ({ authenticatedUser, params }) => {
			const { id: userId } = params;

			const targetUser = await prisma.user.findUnique({
				where: { id: userId },
				select: { id: true, followersCount: true },
			});

			if (!targetUser) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const existingFollow = await prisma.follow.findUnique({
				where: {
					followerId_followingId: {
						followerId: authenticatedUser.id,
						followingId: userId,
					},
				},
				select: { followerId: true },
			});

			if (existingFollow) {
				targetUser.followersCount = await prisma.$transaction(async (tx) => {
					await tx.follow.delete({
						where: {
							followerId_followingId: {
								followerId: authenticatedUser.id,
								followingId: userId,
							},
						},
					});
					await tx.user.update({
						where: { id: authenticatedUser.id },
						data: { followingCount: { decrement: 1 } },
					});
					const updatedTargetUser = await tx.user.update({
						where: { id: userId },
						data: { followersCount: { decrement: 1 } },
						select: { followersCount: true },
					});
					return updatedTargetUser.followersCount;
				});
				await notificationServiceClient.removeNotification({
					eventType: NotificationEventTypes.FOLLOW,
					recipientId: userId,
					initiatorId: authenticatedUser.id,
					groupKey: NotificationGroupKeyBuilder.buildFollow(),
				});
			}

			return {
				message: "Success",
				unfollowedUser: {
					id: targetUser.id,
					isFollowedByAuthenticatedUser: false,
					followersCount: targetUser.followersCount,
				},
			};
		},
		unfollowUserRouteSpecs,
	);

export { unfollowUserRoute };
