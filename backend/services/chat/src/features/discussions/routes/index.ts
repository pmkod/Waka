import { Elysia } from "elysia";
import { addDiscussionMembersRoute } from "./add-discussion-members.route";
import { createDiscussionRoute } from "./create-discussion.route";
import { deleteDiscussionRoute } from "./delete-discussion.route";
import { getDiscussionMediaRoute } from "./get-discussion-media.route";
import { getDiscussionRoute } from "./get-discussion.route";
import { getDiscussionsRoute } from "./get-discussions.route";
import { markDiscussionReadRoute } from "./mark-discussion-read.route";
import { removeDiscussionMemberRoute } from "./remove-discussion-member.route";
import { updateDiscussionMemberRoute } from "./update-discussion-member.route";
import { updateDiscussionRoute } from "./update-discussion.route";

const discussionsRoutes = new Elysia()
	.use(getDiscussionsRoute)
	.use(createDiscussionRoute)
	.use(markDiscussionReadRoute)
	.use(addDiscussionMembersRoute)
	.use(updateDiscussionMemberRoute)
	.use(removeDiscussionMemberRoute)
	.use(getDiscussionRoute)
	.use(getDiscussionMediaRoute)
	.use(updateDiscussionRoute)
	.use(deleteDiscussionRoute);

export { discussionsRoutes };
