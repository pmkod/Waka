import { z } from "zod";

const CreateBookmarkCollectionSchema = z.object({
	name: z.string().trim().min(1).max(60),
	description: z.string().trim().max(280).optional(),
});

const UpdateBookmarkCollectionSchema = CreateBookmarkCollectionSchema;

export { CreateBookmarkCollectionSchema, UpdateBookmarkCollectionSchema };
