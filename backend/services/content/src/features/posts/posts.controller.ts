import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Query,
	UploadedFiles,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { PostMediaLimits, PostsRoutesTag } from "./posts.constants";
import {
	type CreatePostBody,
	CreatePostBodySchema,
	type CursorPaginationQuery,
	CursorPaginationQuerySchema,
	type GetFeedFollowingQuery,
	GetFeedFollowingQuerySchema,
	type IdParams,
	IdParamsSchema,
	type PostIdParams,
	PostIdParamsSchema,
	type SearchPostsQuery,
	SearchPostsQuerySchema,
	type UserIdParams,
	UserIdParamsSchema,
} from "./posts.validation-schemas";
import { PostsService } from "./posts.service";

@ApiTags(PostsRoutesTag)
@Controller("content")
export class PostsController {
	constructor(private readonly postsService: PostsService) {}

	@Post("create-post")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(
		FilesInterceptor("medias", PostMediaLimits.maxCount, {
			limits: { fileSize: PostMediaLimits.maxFileSize },
		}),
	)
	@ApiConsumes("multipart/form-data")
	@ApiOperation({ summary: "Create post" })
	createPost(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreatePostBodySchema }) body: CreatePostBody,
		@UploadedFiles() files?: Express.Multer.File[],
	) {
		return this.postsService.createPost(authenticatedUser.id, body, files);
	}

	@Get("get-feed-following")
	@ApiOperation({
		summary: "Get following feed with cursor pagination and counts",
	})
	getFeedFollowing(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Query({ schema: GetFeedFollowingQuerySchema })
		query: GetFeedFollowingQuery,
	) {
		return this.postsService.getFeedFollowing(authenticatedUser?.id, query);
	}

	@Get("search-posts")
	@ApiOperation({ summary: "Search all posts with cursor pagination" })
	searchPosts(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Query({ schema: SearchPostsQuerySchema }) query: SearchPostsQuery,
	) {
		return this.postsService.searchPosts(authenticatedUser?.id, query);
	}

	@Get("get-user-posts/:userId")
	@ApiOperation({ summary: "Get posts created by a user" })
	getUserPosts(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Query({ schema: CursorPaginationQuerySchema })
		query: CursorPaginationQuery,
	) {
		return this.postsService.getUserPosts(
			authenticatedUser?.id,
			params.userId,
			query,
		);
	}

	@Get("get-user-liked-posts/:userId")
	@ApiOperation({ summary: "Get posts liked by a user" })
	getUserLikedPosts(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: UserIdParamsSchema }) params: UserIdParams,
		@Query({ schema: CursorPaginationQuerySchema })
		query: CursorPaginationQuery,
	) {
		return this.postsService.getUserLikedPosts(
			authenticatedUser?.id,
			params.userId,
			query,
		);
	}

	@Get("get-post-by-id/:id")
	@ApiOperation({ summary: "Get single post by ID" })
	getPostById(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: IdParamsSchema }) params: IdParams,
	) {
		return this.postsService.getPostById(authenticatedUser?.id, params.id);
	}

	@Delete("delete-post/:postId")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Delete a post" })
	deletePost(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: PostIdParamsSchema }) params: PostIdParams,
	) {
		return this.postsService.deletePost(authenticatedUser.id, params.postId);
	}

	@Post("like-post/:postId")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Like a post" })
	likePost(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: PostIdParamsSchema }) params: PostIdParams,
	) {
		return this.postsService.likePost(authenticatedUser.id, params.postId);
	}

	@Delete("unlike-post/:postId")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Unlike a post" })
	unlikePost(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: PostIdParamsSchema }) params: PostIdParams,
	) {
		return this.postsService.unlikePost(authenticatedUser.id, params.postId);
	}

	@Get("get-post-likes/:postId")
	@ApiOperation({ summary: "Get likes for a post" })
	getPostLikes(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: PostIdParamsSchema }) params: PostIdParams,
	) {
		return this.postsService.getPostLikes(authenticatedUser?.id, params.postId);
	}
}
