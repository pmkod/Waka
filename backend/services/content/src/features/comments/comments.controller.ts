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
	UseGuards,
	UseInterceptors,
} from "@nestjs/common";
import { NoFilesInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { CommentsRoutesTag } from "./comments.constants";
import {
	type CommentIdParams,
	CommentIdParamsSchema,
	type CreateCommentInput,
	CreateCommentSchema,
	type DeleteCommentParams,
	DeleteCommentParamsSchema,
	type GetCommentByIdParams,
	GetCommentByIdParamsSchema,
	type GetCommentsQuery,
	GetCommentsQuerySchema,
} from "./comments.validation-schemas";
import { CommentsService } from "./comments.service";

@ApiTags(CommentsRoutesTag)
@Controller("content")
export class CommentsController {
	constructor(private readonly commentsService: CommentsService) {}

	@Post("create-comment")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(NoFilesInterceptor())
	@ApiConsumes("multipart/form-data", "application/json")
	@ApiOperation({ summary: "Add a comment to a post" })
	createComment(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreateCommentSchema }) body: CreateCommentInput,
	) {
		return this.commentsService.createComment(authenticatedUser.id, body);
	}

	@Get("get-comment-by-id/:postId/:commentId")
	@ApiOperation({ summary: "Get a comment and its parent thread" })
	getCommentById(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Param({ schema: GetCommentByIdParamsSchema }) params: GetCommentByIdParams,
	) {
		return this.commentsService.getCommentById(
			authenticatedUser?.id,
			params.postId,
			params.commentId,
		);
	}

	@Get("get-comments")
	@ApiOperation({ summary: "Get comments or replies for a post" })
	getComments(
		@CurrentUser() authenticatedUser: AuthenticatedUser | undefined,
		@Query({ schema: GetCommentsQuerySchema }) query: GetCommentsQuery,
	) {
		return this.commentsService.getComments(authenticatedUser?.id, query);
	}

	@Delete("delete-comment/:id")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Delete a comment" })
	deleteComment(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DeleteCommentParamsSchema }) params: DeleteCommentParams,
	) {
		return this.commentsService.deleteComment(authenticatedUser.id, params.id);
	}

	@Post("like-comment/:commentId")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Like a comment" })
	likeComment(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: CommentIdParamsSchema }) params: CommentIdParams,
	) {
		return this.commentsService.likeComment(
			authenticatedUser.id,
			params.commentId,
		);
	}

	@Delete("unlike-comment/:commentId")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Unlike a comment" })
	unlikeComment(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: CommentIdParamsSchema }) params: CommentIdParams,
	) {
		return this.commentsService.unlikeComment(
			authenticatedUser.id,
			params.commentId,
		);
	}

	@Get("get-comment-likes/:commentId")
	@ApiOperation({ summary: "Get likes for a comment" })
	getCommentLikes(
		@Param({ schema: CommentIdParamsSchema }) params: CommentIdParams,
	) {
		return this.commentsService.getCommentLikes(params.commentId);
	}
}
