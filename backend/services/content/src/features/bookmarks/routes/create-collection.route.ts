import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { Prisma } from "@/generated/prisma/client";
import { BookmarksRoutesTag } from "../bookmarks.constants";
import { CreateBookmarkCollectionSchema } from "../bookmarks.validation-schemas";

const createCollectionRouteSpecs = {
	detail: {
		summary: "Create a bookmark collection",
		tags: [BookmarksRoutesTag],
	},
	body: CreateBookmarkCollectionSchema,
} satisfies RouteSpecs;

const createCollectionRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/create-collection",
		async ({ authenticatedUser, body, set }) => {
			const ownerId = authenticatedUser.id;
			try {
				const collection = await prisma.bookmarkCollection.create({
					data: { ...body, ownerId },
				});
				set.status = HttpStatus.CREATED.code;
				return {
					bookmarkCollection: { ...collection, bookmarksCount: 0 },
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
		createCollectionRouteSpecs,
	);

export { createCollectionRoute };
