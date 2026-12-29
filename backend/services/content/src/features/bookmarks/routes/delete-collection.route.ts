import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { BookmarksRoutesTag } from "../bookmarks.constants";

const DeleteCollectionRequestParams = z.object({
	collectionId: z.string(),
});

const deleteCollectionRouteSpecs = {
	detail: {
		summary:
			"Delete a bookmark collection and bookmarks that are no longer organized",
		tags: [BookmarksRoutesTag],
	},
	params: DeleteCollectionRequestParams,
} satisfies RouteSpecs;

const deleteCollectionRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/content/delete-collection/:collectionId",
		async ({ authenticatedUser, params }) => {
			const ownerId = authenticatedUser.id;
			const { collectionId } = params;
			const collection = await prisma.bookmarkCollection.findFirst({
				where: { id: collectionId, ownerId },
				select: { id: true },
			});
			if (!collection) {
				throw new Exception({
					code: ExceptionCodes.collection_not_found,
					message: "Collection not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const unbookmarkedPostIds = await prisma.$transaction(async (tx) => {
				const collectionItems = await tx.bookmarkCollectionItem.findMany({
					where: { collectionId: collection.id },
					select: {
						postId: true,
						bookmark: {
							select: {
								postId: true,
								_count: { select: { collectionItems: true } },
							},
						},
					},
				});

				await tx.bookmarkCollection.delete({
					where: { id: collection.id },
				});

				if (collectionItems.length > 0) {
					await tx.bookmark.deleteMany({
						where: {
							postId: { in: collectionItems.map((item) => item.postId) },
							ownerId,
							collectionItems: { none: {} },
						},
					});
				}

				return collectionItems
					.filter((item) => item.bookmark._count.collectionItems === 1)
					.map((item) => item.bookmark.postId);
			});

			return {
				message: "Collection deleted successfully",
				unbookmarkedPostIds,
			};
		},
		deleteCollectionRouteSpecs,
	);

export { deleteCollectionRoute };
