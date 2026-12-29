import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { DiscussionsRoutesTag } from "../discussions.constants";
import {
	buildDiscussionResponses,
	discussionDetailsInclude,
	getActiveMembership,
} from "../discussions.service";
import { DiscussionIdParams } from "../discussions.validation-schemas";

const getDiscussionRouteSpecs = {
	detail: {
		summary: "Get one discussion",
		tags: [DiscussionsRoutesTag],
	},
	params: DiscussionIdParams,
} satisfies RouteSpecs;

const getDiscussionRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/chat/get-discussion/:discussionId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { discussionId } = params;
			await getActiveMembership(discussionId, authenticatedUserId);

			const discussion = await prisma.discussion.findUnique({
				where: { id: discussionId },
				include: discussionDetailsInclude,
			});
			if (!discussion) {
				throw new Exception({
					code: ExceptionCodes.discussion_not_found,
					message: "Discussion not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const [presentedDiscussion] = await buildDiscussionResponses(
				[discussion],
				authenticatedUserId,
			);
			return { discussion: presentedDiscussion };
		},
		getDiscussionRouteSpecs,
	);

export { getDiscussionRoute };
