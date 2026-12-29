import { Elysia } from "elysia";
import { z } from "zod";
import type { RouteSpecs } from "@/core/types/route-specs";
import { SearchRoutesTag } from "../search.constants";

const GetSearchSuggestionsRequestQuery = z.object({
	q: z.string().trim().min(1).max(100),
});

const getSearchSuggestionsRouteSpecs = {
	detail: {
		summary: "Get text search suggestions",
		tags: [SearchRoutesTag],
	},
	query: GetSearchSuggestionsRequestQuery,
} satisfies RouteSpecs;

const getSearchSuggestionsRoute = new Elysia().get(
	"/user/get-search-suggestions",
	() => ({ suggestions: [] }),
	getSearchSuggestionsRouteSpecs,
);

export { getSearchSuggestionsRoute };
