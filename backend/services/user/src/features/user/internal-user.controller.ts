import {
	Body,
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRoutesTag } from "./user.constants";
import {
	type CheckBlockRelationshipsInput,
	CheckBlockRelationshipsSchema,
	type GetActiveUsersBatchInput,
	GetActiveUsersBatchSchema,
	type UpdatePostCountInput,
	UpdatePostCountSchema,
	type UpdateUnseenNotificationsCountInput,
	UpdateUnseenNotificationsCountSchema,
	type UserIdParams,
	UserIdParamsSchema,
} from "./user.validation-schemas";
import { UserService } from "./user.service";

@ApiTags(UserRoutesTag)
@Controller("internal/user")
export class InternalUserController {
	constructor(private readonly userService: UserService) {}

	@Get("get-active-user/:userId")
	@ApiOperation({ summary: "Get an active user by ID" })
	getActiveUser(@Param({ schema: UserIdParamsSchema }) params: UserIdParams) {
		return this.userService.getActiveUser(params.userId);
	}

	@Post("get-active-users-batch")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Get multiple active users by their IDs in batch" })
	getActiveUsersBatch(
		@Body({ schema: GetActiveUsersBatchSchema }) body: GetActiveUsersBatchInput,
	) {
		return this.userService.getActiveUsersBatch(body);
	}

	@Post("check-block-relationships")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: "Check block relationships between a user and other users",
	})
	checkBlockRelationships(
		@Body({ schema: CheckBlockRelationshipsSchema })
		body: CheckBlockRelationshipsInput,
	) {
		return this.userService.checkBlockRelationships(body);
	}

	@Get("get-following-ids/:userId")
	@ApiOperation({ summary: "Get followed user IDs for the content service" })
	getFollowingIds(
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
	) {
		return this.userService.getFollowingIds(params.userId);
	}

	@Patch("update-post-count/:userId")
	@ApiOperation({
		summary: "Update a user post count from the content service",
	})
	updatePostCount(
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Body({ schema: UpdatePostCountSchema }) body: UpdatePostCountInput,
	) {
		return this.userService.updatePostCount(params.userId, body);
	}

	@Patch("update-unseen-notifications-count/:userId")
	@ApiOperation({ summary: "Update a user's unseen notification count" })
	updateUnseenNotificationsCount(
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Body({ schema: UpdateUnseenNotificationsCountSchema })
		body: UpdateUnseenNotificationsCountInput,
	) {
		return this.userService.updateUnseenNotificationsCount(params.userId, body);
	}

	@Patch("reset-unseen-notification-count/:userId")
	@ApiOperation({ summary: "Reset a user's unseen notification count" })
	resetUnseenNotificationCount(
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
	) {
		return this.userService.resetUnseenNotificationCount(params.userId);
	}
}
