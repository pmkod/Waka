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
	UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { BookmarksRoutesTag } from "./bookmarks.constants";
import {
	type AddBookmarkBody,
	AddBookmarkBodySchema,
	type BookmarkPostIdParams,
	BookmarkPostIdParamsSchema,
	type CollectionIdParams,
	CollectionIdParamsSchema,
	type CreateBookmarkCollectionInput,
	CreateBookmarkCollectionSchema,
	type GetBookmarksQuery,
	GetBookmarksQuerySchema,
	type GetMyCollectionsQuery,
	GetMyCollectionsQuerySchema,
	type RemoveBookmarkQuery,
	RemoveBookmarkQuerySchema,
	type UpdateBookmarkCollectionInput,
	UpdateBookmarkCollectionSchema,
} from "./bookmarks.validation-schemas";
import { BookmarksService } from "./bookmarks.service";

@ApiTags(BookmarksRoutesTag)
@Controller("content")
@UseGuards(AuthGuard)
export class BookmarksController {
	constructor(private readonly bookmarksService: BookmarksService) {}

	@Post("add-bookmark/:postId")
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Bookmark a post in a collection" })
	addBookmark(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: BookmarkPostIdParamsSchema }) params: BookmarkPostIdParams,
		@Body({ schema: AddBookmarkBodySchema }) body: AddBookmarkBody,
	) {
		return this.bookmarksService.addBookmark(
			authenticatedUser.id,
			params.postId,
			body.bookmarkCollectionId,
		);
	}

	@Delete("remove-bookmark/:postId")
	@ApiOperation({ summary: "Remove a post from a bookmark collection" })
	removeBookmark(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: BookmarkPostIdParamsSchema }) params: BookmarkPostIdParams,
		@Query({ schema: RemoveBookmarkQuerySchema }) query: RemoveBookmarkQuery,
	) {
		return this.bookmarksService.removeBookmark(
			authenticatedUser.id,
			params.postId,
			query.bookmarkCollectionId,
		);
	}

	@Get("get-bookmarks")
	@ApiOperation({
		summary:
			"Get the authenticated user's bookmarked posts, optionally filtered by collection",
	})
	getBookmarks(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: GetBookmarksQuerySchema }) query: GetBookmarksQuery,
	) {
		return this.bookmarksService.getBookmarks(authenticatedUser.id, query);
	}

	@Post("create-collection")
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Create a bookmark collection" })
	createCollection(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreateBookmarkCollectionSchema })
		body: CreateBookmarkCollectionInput,
	) {
		return this.bookmarksService.createCollection(authenticatedUser.id, body);
	}

	@Put("edit-collection/:collectionId")
	@ApiOperation({ summary: "Edit a bookmark collection" })
	editCollection(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: CollectionIdParamsSchema }) params: CollectionIdParams,
		@Body({ schema: UpdateBookmarkCollectionSchema })
		body: UpdateBookmarkCollectionInput,
	) {
		return this.bookmarksService.editCollection(
			authenticatedUser.id,
			params.collectionId,
			body,
		);
	}

	@Get("get-my-collections")
	@ApiOperation({
		summary: "Get the authenticated user's bookmark collections",
	})
	getMyCollections(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: GetMyCollectionsQuerySchema })
		query: GetMyCollectionsQuery,
	) {
		return this.bookmarksService.getMyCollections(authenticatedUser.id, query);
	}

	@Delete("delete-collection/:collectionId")
	@ApiOperation({
		summary:
			"Delete a bookmark collection and bookmarks that are no longer organized",
	})
	deleteCollection(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: CollectionIdParamsSchema }) params: CollectionIdParams,
	) {
		return this.bookmarksService.deleteCollection(
			authenticatedUser.id,
			params.collectionId,
		);
	}
}
