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
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { SearchRoutesTag } from "./search.constants";
import {
	type CreateSearchHistoryInput,
	CreateSearchHistorySchema,
	type GetSearchHistoryQuery,
	GetSearchHistoryQuerySchema,
	type GetSearchSuggestionsQuery,
	GetSearchSuggestionsQuerySchema,
	type HistoryIdParams,
	HistoryIdParamsSchema,
} from "./search.validation-schemas";
import { SearchService } from "./search.service";

@ApiTags(SearchRoutesTag)
@Controller("user")
export class SearchController {
	constructor(private readonly searchService: SearchService) {}

	@Get("get-search-suggestions")
	@ApiOperation({ summary: "Get text search suggestions" })
	getSearchSuggestions(
		@Query({ schema: GetSearchSuggestionsQuerySchema })
		_query: GetSearchSuggestionsQuery,
	) {
		return this.searchService.getSearchSuggestions();
	}

	@Get("get-search-history")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Get the authenticated user's recent searches" })
	getSearchHistory(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: GetSearchHistoryQuerySchema })
		query: GetSearchHistoryQuery,
	) {
		return this.searchService.getSearchHistory(authenticatedUser.id, query);
	}

	@Post("create-search-history")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({
		summary: "Add an item to the authenticated user's search history",
	})
	createSearchHistory(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreateSearchHistorySchema }) body: CreateSearchHistoryInput,
	) {
		return this.searchService.createSearchHistory(authenticatedUser.id, body);
	}

	@Delete("delete-search-history-item/:historyId")
	@UseGuards(AuthGuard)
	@ApiOperation({
		summary: "Delete one item from the authenticated user's search history",
	})
	deleteSearchHistoryItem(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: HistoryIdParamsSchema }) params: HistoryIdParams,
	) {
		return this.searchService.deleteSearchHistoryItem(
			authenticatedUser.id,
			params.historyId,
		);
	}

	@Delete("clear-search-history")
	@UseGuards(AuthGuard)
	@ApiOperation({ summary: "Clear the authenticated user's search history" })
	clearSearchHistory(@CurrentUser() authenticatedUser: AuthenticatedUser) {
		return this.searchService.clearSearchHistory(authenticatedUser.id);
	}
}
