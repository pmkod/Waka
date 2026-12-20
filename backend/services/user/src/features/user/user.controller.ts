import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Put,
	Query,
	UploadedFiles,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { ProfileMediaLimits, UserRoutesTag } from "./user.constants";
import {
	type ChangePasswordInput,
	ChangePasswordSchema,
	type CompleteEmailChangeInput,
	CompleteEmailChangeSchema,
	type CursorPaginationStringLimitQuery,
	CursorPaginationStringLimitQuerySchema,
	type FollowSuggestionsQuery,
	FollowSuggestionsQuerySchema,
	type IdParams,
	IdParamsSchema,
	type RequestEmailChangeInput,
	RequestEmailChangeSchema,
	type SearchUsersQuery,
	SearchUsersQuerySchema,
	type UpdateProfileBody,
	UpdateProfileBodySchema,
	type UserConnectionsQuery,
	UserConnectionsQuerySchema,
	type UserIdParams,
	UserIdParamsSchema,
	type UsernameParams,
	UsernameParamsSchema,
} from "./user.validation-schemas";
import { UserService } from "./user.service";

@ApiTags(UserRoutesTag)
@Controller("user")
export class UserController {
	constructor(private readonly userService: UserService) {}

	@Get("get-me")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Get current authenticated user profile" })
	getMe(@CurrentUser() authenticatedUser: AuthenticatedUser) {
		return this.userService.getMe(authenticatedUser.id);
	}

	@Get("get-blocked-users")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Get users blocked by the authenticated user" })
	getBlockedUsers(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: CursorPaginationStringLimitQuerySchema })
		query: CursorPaginationStringLimitQuery,
	) {
		return this.userService.getBlockedUsers(authenticatedUser.id, query);
	}

	@Get("get-follow-suggestions")
	@UseGuards(AuthGuard)
	@ApiOperation({
		summary: "Get follow suggestions for the authenticated user",
	})
	getFollowSuggestions(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: FollowSuggestionsQuerySchema })
		query: FollowSuggestionsQuery,
	) {
		return this.userService.getFollowSuggestions(authenticatedUser.id, query);
	}

	@Get("search-users")
	@ApiOperation({ summary: "Search users with cursor pagination" })
	searchUsers(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Query({ schema: SearchUsersQuerySchema }) query: SearchUsersQuery,
	) {
		return this.userService.searchUsers(authenticatedUser?.id, query);
	}

	@Get("get-user-by-username/:username")
	@ApiOperation({ summary: "Get a public user profile by username" })
	getUserByUsername(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UsernameParamsSchema }) params: UsernameParams,
	) {
		return this.userService.getUserByUsername(
			params.username,
			authenticatedUser?.id,
		);
	}

	@Get("get-user-by-id/:userId")
	@ApiOperation({ summary: "Get user by ID" })
	getUserById(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
	) {
		return this.userService.getUserById(params.userId, authenticatedUser?.id);
	}

	@Get("get-user-followers/:userId")
	@ApiOperation({ summary: "Get a user's followers with cursor pagination" })
	getUserFollowers(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Query({ schema: UserConnectionsQuerySchema }) query: UserConnectionsQuery,
	) {
		return this.userService.getUserFollowers(
			params.userId,
			authenticatedUser?.id,
			query,
		);
	}

	@Get("get-user-following/:userId")
	@ApiOperation({
		summary: "Get users followed by a user with cursor pagination",
	})
	getUserFollowing(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Query({ schema: UserConnectionsQuerySchema }) query: UserConnectionsQuery,
	) {
		return this.userService.getUserFollowing(
			params.userId,
			authenticatedUser?.id,
			query,
		);
	}

	@Put("update-profile")
	@UseGuards(AuthGuard)
	@UseInterceptors(
		FileFieldsInterceptor(
			[
				{ name: "profilePicture", maxCount: 1 },
				{ name: "coverPicture", maxCount: 1 },
			],
			{ limits: { fileSize: ProfileMediaLimits.coverPictureMaxBytes } },
		),
	)
	@ApiConsumes("multipart/form-data")
	@ApiOperation({ summary: "Update current authenticated user profile" })
	updateProfile(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: UpdateProfileBodySchema }) body: UpdateProfileBody,
		@UploadedFiles()
		files?: {
			profilePicture?: Express.Multer.File[];
			coverPicture?: Express.Multer.File[];
		},
	) {
		return this.userService.updateProfile(authenticatedUser.id, body, files);
	}

	@Put("change-password")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Change current user password" })
	changePassword(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: ChangePasswordSchema }) body: ChangePasswordInput,
	) {
		return this.userService.changePassword(authenticatedUser.id, body);
	}

	@Post("request-email-change")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Request an email address change" })
	requestEmailChange(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: RequestEmailChangeSchema }) body: RequestEmailChangeInput,
	) {
		return this.userService.requestEmailChange(authenticatedUser.id, body);
	}

	@Put("change-email")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Change current user email after verification" })
	changeEmail(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CompleteEmailChangeSchema }) body: CompleteEmailChangeInput,
	) {
		return this.userService.changeEmail(authenticatedUser.id, body);
	}

	@Post("follow-user/:id")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Follow a user" })
	followUser(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: IdParamsSchema }) params: IdParams,
	) {
		return this.userService.followUser(authenticatedUser.id, params.id);
	}

	@Delete("unfollow-user/:id")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Unfollow a user" })
	unfollowUser(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: IdParamsSchema }) params: IdParams,
	) {
		return this.userService.unfollowUser(authenticatedUser.id, params.id);
	}

	@Post("block-user/:id")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: "Block a user and remove follows in both directions",
	})
	blockUser(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: IdParamsSchema }) params: IdParams,
	) {
		return this.userService.blockUser(authenticatedUser.id, params.id);
	}

	@Delete("unblock-user/:id")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Unblock a user" })
	unblockUser(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: IdParamsSchema }) params: IdParams,
	) {
		return this.userService.unblockUser(authenticatedUser.id, params.id);
	}
}
