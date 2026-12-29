import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { BookmarksRoutesTag } from "../bookmarks.constants";

const AddBookmarkRequestParams = z.object({
	postId: z.string(),
});

const AddBookmarkRequestBody = z.object({
	bookmarkCollectionId: z.string().min(1),
});

const addBookmarkRouteSpecs = {
	detail: {
		summary: "Bookmark a post in a collection",
		tags: [BookmarksRoutesTag],
	},
	params: AddBookmarkRequestParams,
	body: AddBookmarkRequestBody,
} satisfies RouteSpecs;

const addBookmarkRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/add-bookmark/:postId",
		async ({ authenticatedUser, params, body, set }) => {
			const ownerId = authenticatedUser.id;
			const { postId } = params;
			const { bookmarkCollectionId } = body;

			const post = await prisma.post.findFirst({
				where: { id: postId, exists: true },
				select: { id: true },
			});
			const collection = await prisma.bookmarkCollection.findFirst({
				where: { id: bookmarkCollectionId, ownerId },
				select: { id: true },
			});
			if (!post) {
				throw new Exception({
					code: ExceptionCodes.post_not_found,
					message: "Post not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			if (!collection) {
				throw new Exception({
					code: ExceptionCodes.collection_not_found,
					message: "Collection not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			await prisma.$transaction(async (tx) => {
				await tx.bookmark.upsert({
					where: { postId_ownerId: { postId, ownerId } },
					create: { postId, ownerId },
					update: {},
				});

				await tx.bookmarkCollectionItem.upsert({
					where: {
						collectionId_postId_ownerId: {
							collectionId: bookmarkCollectionId,
							postId,
							ownerId,
						},
					},
					create: {
						collectionId: bookmarkCollectionId,
						postId,
						ownerId,
					},
					update: {},
				});
			});

			set.status = HttpStatus.CREATED.code;
			return {
				message: "Post added to collection",
				post: {
					id: post.id,
					isBookmarkedByAuthenticatedUser: true,
				},
			};
		},
		addBookmarkRouteSpecs,
	);

export { addBookmarkRoute };
