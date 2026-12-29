import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { DiscussionsRoutesTag } from "../discussions.constants";
import {
	buildDiscussionResponses,
	discussionDetailsInclude,
	requireGroupManager,
} from "../discussions.service";
import {
	DiscussionIdParams,
	UpdateDiscussionRequestBody,
} from "../discussions.validation-schemas";

const updateDiscussionRouteSpecs = {
	detail: {
		summary: "Update a group discussion",
		tags: [DiscussionsRoutesTag],
	},
	params: DiscussionIdParams,
	body: UpdateDiscussionRequestBody,
} satisfies RouteSpecs;

const updateDiscussionRoute = new Elysia()
	.use(requireUserAuthentication)
	.patch(
		"/chat/update-discussion/:discussionId",
		async ({ authenticatedUser, params, body }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			await requireGroupManager(discussionId, authenticatedUserId);

			const data: Prisma.DiscussionUpdateInput = {};

			if (body.name !== undefined) {
				data.name = body.name;
			}

			if (body.description !== undefined) {
				data.description = body.description || null;
			}

			const discussion = await prisma.discussion.update({
				where: { id: discussionId },
				data,
				include: discussionDetailsInclude,
			});
			const [presentedDiscussion] = await buildDiscussionResponses(
				[discussion],
				authenticatedUserId,
			);
			return { discussion: presentedDiscussion };
		},
		updateDiscussionRouteSpecs,
	);

export { updateDiscussionRoute };
