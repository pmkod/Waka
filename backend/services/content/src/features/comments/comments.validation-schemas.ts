import { z } from "zod";

export const CreateCommentSchema = z.object({
	postId: z.string().min(1),
	parentCommentId: z.string().optional(),
	content: z.string().min(1).max(2000),
});

export const CommentIdParamsSchema = z.object({
	commentId: z.string().min(1),
});

export const DeleteCommentParamsSchema = z.object({
	id: z.string().min(1),
});

export const GetCommentByIdParamsSchema = z.object({
	postId: z.string().min(1),
	commentId: z.string().min(1),
});

export const GetCommentsQuerySchema = z.object({
	postId: z.string().min(1),
	parentCommentId: z.string().optional(),
	page: z.string().optional().default("1"),
	limit: z.string().optional().default("7"),
});

export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;
export type CommentIdParams = z.infer<typeof CommentIdParamsSchema>;
export type DeleteCommentParams = z.infer<typeof DeleteCommentParamsSchema>;
export type GetCommentByIdParams = z.infer<typeof GetCommentByIdParamsSchema>;
export type GetCommentsQuery = z.infer<typeof GetCommentsQuerySchema>;
