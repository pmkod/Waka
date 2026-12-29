import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { DiscussionsRoutesTag } from "../discussions.constants";
import {
	getActiveMembership,
	getUnreadMessageCount,
} from "../discussions.service";
import {
	DiscussionIdParams,
	MarkDiscussionReadRequestBody,
} from "../discussions.validation-schemas";

const markDiscussionReadRouteSpecs = {
	detail: {
		summary: "Mark a discussion as read",
		tags: [DiscussionsRoutesTag],
	},
	params: DiscussionIdParams,
	body: MarkDiscussionReadRequestBody,
} satisfies RouteSpecs;

const markDiscussionReadRoute = new Elysia()
	.use(requireUserAuthentication)
	.patch(
		"/chat/mark-discussion-read/:discussionId",
		async ({ authenticatedUser, params, body }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			const { messageId } = body;
			await getActiveMembership(discussionId, authenticatedUserId);

			let readAt = new Date();
			if (messageId) {
				const message = await prisma.message.findFirst({
					where: { id: messageId, discussionId },
					select: { createdAt: true },
				});
				if (!message) {
					throw new Exception({
						message: "Message not found in this discussion",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
				readAt = message.createdAt;
			}

			await prisma.discussionMember.updateMany({
				where: {
					discussionId,
					userId: authenticatedUserId,
					hasLeft: false,
					isDeleted: false,
					lastReadAt: { lt: readAt },
				},
				data: { lastReadAt: readAt },
			});
			const membership = await prisma.discussionMember.findUniqueOrThrow({
				where: {
					discussionId_userId: { discussionId, userId: authenticatedUserId },
				},
				select: { lastReadAt: true },
			});
			const unreadCount = await getUnreadMessageCount(
				discussionId,
				authenticatedUserId,
				membership.lastReadAt,
			);

			return { readAt: membership.lastReadAt, unreadCount };
		},
		markDiscussionReadRouteSpecs,
	);

export { markDiscussionReadRoute };
