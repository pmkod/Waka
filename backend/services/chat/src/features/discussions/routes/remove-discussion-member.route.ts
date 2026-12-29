import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { DiscussionMembersRoutesTag } from "../discussions.constants";
import {
	getActiveMembership,
	requireGroupManager,
} from "../discussions.service";
import { DiscussionMemberParams } from "../discussions.validation-schemas";

const removeDiscussionMemberRouteSpecs = {
	detail: {
		summary: "Leave a group or remove one of its members",
		tags: [DiscussionMembersRoutesTag],
	},
	params: DiscussionMemberParams,
} satisfies RouteSpecs;

const removeDiscussionMemberRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/chat/remove-discussion-member/:discussionId/:userId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId, userId } = params;
			const isLeaving = userId === authenticatedUserId;
			const actorMembership = isLeaving
				? await getActiveMembership(discussionId, authenticatedUserId)
				: await requireGroupManager(discussionId, authenticatedUserId);

			if (actorMembership.discussion.type !== "GROUP") {
				throw new Exception({
					code: ExceptionCodes.member_cannot_leave_private_discussion,
					message: "Members cannot leave a private discussion",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}
			const targetMembership = await prisma.discussionMember.findUnique({
				where: { discussionId_userId: { discussionId, userId } },
			});
			if (!targetMembership || targetMembership.hasLeft) {
				throw new Exception({
					code: ExceptionCodes.group_member_not_found,
					message: "Group member not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			if (!isLeaving) {
				if (targetMembership.role === "OWNER") {
					throw new Exception({
						code: ExceptionCodes.group_owner_cannot_be_removed,
						message: "The group owner cannot be removed",
						status: HttpStatus.FORBIDDEN.code,
					});
				}
				if (
					targetMembership.role === "ADMIN" &&
					actorMembership.role !== "OWNER"
				) {
					throw new Exception({
						code: ExceptionCodes.owner_required_to_remove_admin,
						message: "Only the owner can remove an administrator",
						status: HttpStatus.FORBIDDEN.code,
					});
				}
			}

			await prisma.$transaction(async (tx) => {
				if (isLeaving && targetMembership.role === "OWNER") {
					const successor = await tx.discussionMember.findFirst({
						where: {
							discussionId,
							userId: { not: userId },
							hasLeft: false,
						},
						orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
						select: { discussionId: true, userId: true },
					});
					if (successor) {
						await tx.discussionMember.update({
							where: {
								discussionId_userId: {
									discussionId: successor.discussionId,
									userId: successor.userId,
								},
							},
							data: { role: "OWNER" },
						});
					}
				}

				await tx.discussionMember.update({
					where: { discussionId_userId: { discussionId, userId } },
					data: { hasLeft: true, isDeleted: true, isBlocked: false },
				});
			});

			return {
				message: isLeaving
					? "Left discussion successfully"
					: "Discussion member removed successfully",
				userId,
			};
		},
		removeDiscussionMemberRouteSpecs,
	);

export { removeDiscussionMemberRoute };
