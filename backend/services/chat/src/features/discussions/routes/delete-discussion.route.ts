import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { DiscussionsRoutesTag } from "../discussions.constants";
import { getActiveMembership } from "../discussions.service";
import { DiscussionIdParams } from "../discussions.validation-schemas";

const deleteDiscussionRouteSpecs = {
	detail: {
		summary: "Soft-delete a discussion for the authenticated member",
		tags: [DiscussionsRoutesTag],
	},
	params: DiscussionIdParams,
} satisfies RouteSpecs;

const deleteDiscussionRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/chat/delete-discussion/:discussionId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			await getActiveMembership(discussionId, authenticatedUserId);

			await prisma.discussionMember.update({
				where: {
					discussionId_userId: {
						discussionId,
						userId: authenticatedUserId,
					},
				},
				data: { isDeleted: true },
			});

			return { message: "Discussion deleted successfully" };
		},
		deleteDiscussionRouteSpecs,
	);

export { deleteDiscussionRoute };
