import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SearchRoutesTag } from "../search.constants";

const clearSearchHistoryRouteSpecs = {
	detail: {
		summary: "Clear the authenticated user's search history",
		tags: [SearchRoutesTag],
	},
} satisfies RouteSpecs;

const clearSearchHistoryRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/user/clear-search-history",
		async ({ authenticatedUser }) => {
			await prisma.searchHistory.deleteMany({
				where: { searcherId: authenticatedUser.id },
			});

			return { message: "Search history cleared successfully" };
		},
		clearSearchHistoryRouteSpecs,
	);

export { clearSearchHistoryRoute };
