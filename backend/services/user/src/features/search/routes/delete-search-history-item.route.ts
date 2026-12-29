import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SearchRoutesTag } from "../search.constants";

const DeleteSearchHistoryItemRequestParams = z.object({
	historyId: z.string(),
});

const deleteSearchHistoryItemRouteSpecs = {
	detail: {
		summary: "Delete one item from the authenticated user's search history",
		tags: [SearchRoutesTag],
	},
	params: DeleteSearchHistoryItemRequestParams,
} satisfies RouteSpecs;

const deleteSearchHistoryItemRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/user/delete-search-history-item/:historyId",
		async ({ authenticatedUser, params }) => {
			const { historyId } = params;

			const result = await prisma.searchHistory.deleteMany({
				where: { id: historyId, searcherId: authenticatedUser.id },
			});

			return {
				message:
					result.count > 0
						? "Search history item deleted successfully"
						: "Search history item not found",
			};
		},
		deleteSearchHistoryItemRouteSpecs,
	);

export { deleteSearchHistoryItemRoute };
