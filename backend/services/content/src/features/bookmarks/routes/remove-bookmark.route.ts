import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { BookmarksRoutesTag } from "../bookmarks.constants";

const RemoveBookmarkRequestParams = z.object({
	postId: z.string(),
});

const RemoveBookmarkRequestQuery = z.object({
	bookmarkCollectionId: z.string().min(1),
});

const removeBookmarkRouteSpecs = {
	detail: {
		summary: "Remove a post from a bookmark collection",
		tags: [BookmarksRoutesTag],
	},
	params: RemoveBookmarkRequestParams,
	query: RemoveBookmarkRequestQuery,
} satisfies RouteSpecs;

const removeBookmarkRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/remove-bookmark/:postId",
		async ({ authenticatedUser, params, query }) => {
			const ownerId = authenticatedUser.id;
			const { postId } = params;
			const { bookmarkCollectionId } = query;

			const collection = await prisma.bookmarkCollection.findFirst({
				where: { id: bookmarkCollectionId, ownerId },
				select: { id: true },
			});
			if (!collection) {
				throw new Exception({
					code: ExceptionCodes.collection_not_found,
					message: "Collection not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const isBookmarked = await prisma.$transaction(async (tx) => {
				const bookmark = await tx.bookmark.findUnique({
					where: { postId_ownerId: { postId, ownerId } },
					select: { postId: true },
				});
				if (!bookmark) return false;

				await tx.bookmarkCollectionItem.deleteMany({
					where: {
						collectionId: bookmarkCollectionId,
						postId,
						ownerId,
					},
				});

				const remainingCollectionItems = await tx.bookmarkCollectionItem.count({
					where: { postId, ownerId },
				});
				if (remainingCollectionItems === 0) {
					await tx.bookmark.delete({
						where: { postId_ownerId: { postId, ownerId } },
					});
					return false;
				}

				return true;
			});

			return {
				message: "Post removed from collection",
				post: {
					id: postId,
					isBookmarkedByAuthenticatedUser: isBookmarked,
				},
			};
		},
		removeBookmarkRouteSpecs,
	);

export { removeBookmarkRoute };
