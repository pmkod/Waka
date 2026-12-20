import { z } from "zod";

export const CreateBookmarkCollectionSchema = z.object({
	name: z.string().trim().min(1).max(60),
	description: z.string().trim().max(280).optional(),
});

export const UpdateBookmarkCollectionSchema = CreateBookmarkCollectionSchema;

export const AddBookmarkBodySchema = z.object({
	bookmarkCollectionId: z.string().min(1),
});

export const RemoveBookmarkQuerySchema = z.object({
	bookmarkCollectionId: z.string().min(1),
});

export const CollectionIdParamsSchema = z.object({
	collectionId: z.string().min(1),
});

export const BookmarkPostIdParamsSchema = z.object({
	postId: z.string().min(1),
});

export const GetBookmarksQuerySchema = z
	.object({
		bookmarkCollectionId: z.string().optional(),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const GetMyCollectionsQuerySchema = z
	.object({
		postId: z.string().optional(),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
		q: z.string().optional(),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export type CreateBookmarkCollectionInput = z.infer<
	typeof CreateBookmarkCollectionSchema
>;
export type UpdateBookmarkCollectionInput = z.infer<
	typeof UpdateBookmarkCollectionSchema
>;
export type AddBookmarkBody = z.infer<typeof AddBookmarkBodySchema>;
export type RemoveBookmarkQuery = z.infer<typeof RemoveBookmarkQuerySchema>;
export type CollectionIdParams = z.infer<typeof CollectionIdParamsSchema>;
export type BookmarkPostIdParams = z.infer<typeof BookmarkPostIdParamsSchema>;
export type GetBookmarksQuery = z.infer<typeof GetBookmarksQuerySchema>;
export type GetMyCollectionsQuery = z.infer<typeof GetMyCollectionsQuerySchema>;
