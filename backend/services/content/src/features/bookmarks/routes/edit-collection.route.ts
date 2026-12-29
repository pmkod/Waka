import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { Prisma } from "@/generated/prisma/client";
import { BookmarksRoutesTag } from "../bookmarks.constants";
import { UpdateBookmarkCollectionSchema } from "../bookmarks.validation-schemas";

const EditCollectionRequestParams = z.object({
	collectionId: z.string(),
});

const editCollectionRouteSpecs = {
	detail: {
		summary: "Edit a bookmark collection",
		tags: [BookmarksRoutesTag],
	},
	params: EditCollectionRequestParams,
	body: UpdateBookmarkCollectionSchema,
} satisfies RouteSpecs;

const editCollectionRoute = new Elysia()
	.use(requireUserAuthentication)
	.put(
		"/content/edit-collection/:collectionId",
		async ({ authenticatedUser, params, body }) => {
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

			try {
				const updatedCollection = await prisma.bookmarkCollection.update({
					where: { id: collection.id },
					data: body,
					select: {
						id: true,
						ownerId: true,
						name: true,
						description: true,
						createdAt: true,
						updatedAt: true,
						_count: {
							select: {
								items: { where: { bookmark: { post: { exists: true } } } },
							},
						},
					},
				});

				const { _count, ...result } = updatedCollection;
				return {
					bookmarkCollection: { ...result, bookmarksCount: _count.items },
				};
			} catch (error) {
				if (
					error instanceof Prisma.PrismaClientKnownRequestError &&
					error.code === "P2002"
				) {
					throw new Exception({
						code: ExceptionCodes.collection_name_already_exists,
						message: "A collection with this name already exists",
						status: HttpStatus.CONFLICT.code,
					});
				}
				throw error;
			}
		},
		editCollectionRouteSpecs,
	);

export { editCollectionRoute };
