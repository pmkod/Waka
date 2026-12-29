import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { DiscussionMembersRoutesTag } from "../discussions.constants";
import { uniqueOtherUserIds } from "../discussions.functions";
import { requireGroupManager } from "../discussions.service";
import {
	AddDiscussionMembersRequestBody,
	DiscussionIdParams,
} from "../discussions.validation-schemas";

const addDiscussionMembersRouteSpecs = {
	detail: {
		summary: "Add members to a group discussion",
		tags: [DiscussionMembersRoutesTag],
	},
	params: DiscussionIdParams,
	body: AddDiscussionMembersRequestBody,
} satisfies RouteSpecs;

const addDiscussionMembersRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/chat/add-discussion-members/:discussionId",
		async ({ authenticatedUser, params, body }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			const { userIds } = body;
			await requireGroupManager(discussionId, authenticatedUserId);

			const uniqueUserIds = uniqueOtherUserIds(userIds, authenticatedUserId);
			if (uniqueUserIds.length === 0) {
				throw new Exception({
					code: ExceptionCodes.no_new_member,
					message: "No new member was provided",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}
			const [{ users }, relationships] = await Promise.all([
				userServiceClient.fetchActiveUsersBatch(uniqueUserIds),
				userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					uniqueUserIds,
				),
			]);
			const blockedUserIds = new Set(relationships.blockedUserIds);
			const blockedByUserIds = new Set(relationships.blockedByUserIds);
			const usersMap = new Map(
				users.map((user) => [
					user.id,
					{
						...user,
						isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
						hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
					},
				]),
			);
			const missingUserIds = uniqueUserIds.filter(
				(userId) => !usersMap.has(userId),
			);
			if (missingUserIds.length > 0) {
				throw new Exception({
					code: ExceptionCodes.users_not_found,
					message: `Users not found: ${missingUserIds.join(", ")}`,
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			const blockedUser = uniqueUserIds.find((userId) => {
				const user = usersMap.get(userId);
				return (
					user?.isBlockedByAuthenticatedUser ||
					user?.hasBlockedAuthenticatedInUser
				);
			});
			if (blockedUser) {
				throw new Exception({
					code: ExceptionCodes.blocked_user_in_group,
					message: "A group cannot include a blocked user",
					status: HttpStatus.FORBIDDEN.code,
				});
			}

			const activeMembers = await prisma.discussionMember.findMany({
				where: {
					discussionId,
					userId: { in: uniqueUserIds },
					hasLeft: false,
				},
				select: { userId: true },
			});
			const activeUserIds = new Set(
				activeMembers.map((member) => member.userId),
			);
			const addedUserIds = uniqueUserIds.filter(
				(userId) => !activeUserIds.has(userId),
			);
			const now = new Date();

			await prisma.$transaction(
				addedUserIds.map((userId) =>
					prisma.discussionMember.upsert({
						where: { discussionId_userId: { discussionId, userId } },
						create: {
							discussionId,
							userId,
							role: "MEMBER",
							joinedAt: now,
							lastReadAt: now,
						},
						update: {
							role: "MEMBER",
							joinedAt: now,
							lastReadAt: now,
							hasLeft: false,
							isDeleted: false,
							isBlocked: false,
						},
					}),
				),
			);

			return { addedUserIds, addedCount: addedUserIds.length };
		},
		addDiscussionMembersRouteSpecs,
	);

export { addDiscussionMembersRoute };
