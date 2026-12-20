import { z } from "zod";

export const GetSearchSuggestionsQuerySchema = z.object({
	q: z.string().trim().min(1).max(100),
});

export const GetSearchHistoryQuerySchema = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("20"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const CreateSearchHistorySchema = z.object({
	text: z.string().trim().max(255).optional(),
	searchedUserId: z.string().optional(),
});

export const HistoryIdParamsSchema = z.object({
	historyId: z.string().min(1),
});

export type GetSearchSuggestionsQuery = z.infer<
	typeof GetSearchSuggestionsQuerySchema
>;
export type GetSearchHistoryQuery = z.infer<typeof GetSearchHistoryQuerySchema>;
export type CreateSearchHistoryInput = z.infer<
	typeof CreateSearchHistorySchema
>;
export type HistoryIdParams = z.infer<typeof HistoryIdParamsSchema>;
