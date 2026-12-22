import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	Res,
	UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { NodeResponse } from "@nestjs/platform-node";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import {
	DiscussionMembersRoutesTag,
	DiscussionsRoutesTag,
} from "./discussions.constants";
import {
	type AddDiscussionMembersInput,
	AddDiscussionMembersSchema,
	type CreateDiscussionInput,
	CreateDiscussionSchema,
	type DiscussionIdParams,
	DiscussionIdParamsSchema,
	type DiscussionMemberParams,
	DiscussionMemberParamsSchema,
	type GetDiscussionMediaQuery,
	GetDiscussionMediaQuerySchema,
	type GetDiscussionsQuery,
	GetDiscussionsQuerySchema,
	type MarkDiscussionReadInput,
	MarkDiscussionReadSchema,
	type UpdateDiscussionInput,
	type UpdateDiscussionMemberInput,
	UpdateDiscussionMemberSchema,
	UpdateDiscussionSchema,
} from "./discussions.validation-schemas";
import { DiscussionsService } from "./discussions.service";

@ApiTags(DiscussionsRoutesTag)
@Controller("chat")
@UseGuards(AuthGuard)
export class DiscussionsController {
	constructor(private readonly discussionsService: DiscussionsService) {}

	@Get("get-discussions")
	@ApiOperation({ summary: "Get the authenticated user's discussions" })
	getDiscussions(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: GetDiscussionsQuerySchema }) query: GetDiscussionsQuery,
	) {
		return this.discussionsService.getDiscussions(authenticatedUser.id, query);
	}

	@Post("create-discussion")
	@ApiOperation({ summary: "Create a private or group discussion" })
	async createDiscussion(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreateDiscussionSchema }) body: CreateDiscussionInput,
		@Res({ passthrough: true }) res: NodeResponse,
	) {
		const result = await this.discussionsService.createDiscussion(
			authenticatedUser.id,
			body,
		);
		res.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
		return result;
	}

	@Patch("mark-discussion-read/:discussionId")
	@ApiOperation({ summary: "Mark a discussion as read" })
	markDiscussionRead(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Body({ schema: MarkDiscussionReadSchema }) body: MarkDiscussionReadInput,
	) {
		return this.discussionsService.markDiscussionRead(
			authenticatedUser.id,
			params.discussionId,
			body,
		);
	}

	@Post("add-discussion-members/:discussionId")
	@HttpCode(HttpStatus.OK)
	@ApiTags(DiscussionMembersRoutesTag)
	@ApiOperation({ summary: "Add members to a group discussion" })
	addDiscussionMembers(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Body({ schema: AddDiscussionMembersSchema })
		body: AddDiscussionMembersInput,
	) {
		return this.discussionsService.addDiscussionMembers(
			authenticatedUser.id,
			params.discussionId,
			body,
		);
	}

	@Patch("update-discussion-member/:discussionId/:userId")
	@ApiTags(DiscussionMembersRoutesTag)
	@ApiOperation({ summary: "Promote or demote a group member" })
	updateDiscussionMember(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionMemberParamsSchema })
		params: DiscussionMemberParams,
		@Body({ schema: UpdateDiscussionMemberSchema })
		body: UpdateDiscussionMemberInput,
	) {
		return this.discussionsService.updateDiscussionMember(
			authenticatedUser.id,
			params.discussionId,
			params.userId,
			body,
		);
	}

	@Delete("remove-discussion-member/:discussionId/:userId")
	@ApiTags(DiscussionMembersRoutesTag)
	@ApiOperation({ summary: "Leave a group or remove one of its members" })
	removeDiscussionMember(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionMemberParamsSchema })
		params: DiscussionMemberParams,
	) {
		return this.discussionsService.removeDiscussionMember(
			authenticatedUser.id,
			params.discussionId,
			params.userId,
		);
	}

	@Get("get-discussion/:discussionId")
	@ApiOperation({ summary: "Get one discussion" })
	getDiscussion(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
	) {
		return this.discussionsService.getDiscussion(
			authenticatedUser.id,
			params.discussionId,
		);
	}

	@Get("get-discussion-media/:discussionId")
	@ApiOperation({ summary: "Get media shared in a discussion" })
	getDiscussionMedia(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Query({ schema: GetDiscussionMediaQuerySchema })
		query: GetDiscussionMediaQuery,
	) {
		return this.discussionsService.getDiscussionMedia(
			authenticatedUser.id,
			params.discussionId,
			query,
		);
	}

	@Patch("update-discussion/:discussionId")
	@ApiOperation({ summary: "Update a group discussion" })
	updateDiscussion(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Body({ schema: UpdateDiscussionSchema }) body: UpdateDiscussionInput,
	) {
		return this.discussionsService.updateDiscussion(
			authenticatedUser.id,
			params.discussionId,
			body,
		);
	}

	@Delete("delete-discussion/:discussionId")
	@ApiOperation({
		summary: "Soft-delete a discussion for the authenticated member",
	})
	deleteDiscussion(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
	) {
		return this.discussionsService.deleteDiscussion(
			authenticatedUser.id,
			params.discussionId,
		);
	}
}
