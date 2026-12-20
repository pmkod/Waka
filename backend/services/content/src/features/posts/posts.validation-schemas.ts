import { z } from "zod";
import { PostMediaLimits, PostMediaMimeTypes } from "./posts.constants";

export const CreatePostBodySchema = z.object({
	text: z.string().trim().max(5000).optional().default(""),
});

export const UploadedPostMediaSchema = z.object({
	originalname: z.string(),
	mimetype: z.enum(PostMediaMimeTypes),
	size: z.number().int().min(1).max(PostMediaLimits.maxFileSize),
	buffer: z.instanceof(Buffer),
});

export const UploadedPostMediasSchema = z
	.array(UploadedPostMediaSchema)
	.max(PostMediaLimits.maxCount);

export const PostIdParamsSchema = z.object({
	postId: z.string().min(1),
});

export const IdParamsSchema = z.object({
	id: z.string().min(1),
});

export const UserIdParamsSchema = z.object({
	userId: z.string().min(1),
});

export const GetFeedFollowingQuerySchema = z
	.object({
		authorId: z.string().optional(),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const SearchPostsQuerySchema = z
	.object({
		q: z.string().optional().default(""),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const CursorPaginationQuerySchema = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export type CreatePostBody = z.infer<typeof CreatePostBodySchema>;
export type UploadedPostMedia = z.infer<typeof UploadedPostMediaSchema>;
export type UploadedPostMedias = z.infer<typeof UploadedPostMediasSchema>;
export type PostIdParams = z.infer<typeof PostIdParamsSchema>;
export type IdParams = z.infer<typeof IdParamsSchema>;
export type UserIdParams = z.infer<typeof UserIdParamsSchema>;
export type GetFeedFollowingQuery = z.infer<typeof GetFeedFollowingQuerySchema>;
export type SearchPostsQuery = z.infer<typeof SearchPostsQuerySchema>;
export type CursorPaginationQuery = z.infer<typeof CursorPaginationQuerySchema>;
