import { z } from "zod";

const OptionalIdSchema = z.string().trim().min(1).optional();

export const CreateReportSchema = z
	.object({
		reasonId: OptionalIdSchema,
		reasonText: z.string().trim().max(280).optional(),
		description: z.string().trim().max(2000).optional(),
		postId: OptionalIdSchema,
		commentId: OptionalIdSchema,
		userId: OptionalIdSchema,
		discussionId: OptionalIdSchema,
	})
	.refine(
		(value) =>
			[value.postId, value.commentId, value.userId, value.discussionId].filter(
				Boolean,
			).length === 1,
		{
			message: "Exactly one report target is required",
		},
	)
	.refine((value) => Boolean(value.reasonId || value.reasonText?.trim()), {
		message: "A report reason is required",
		path: ["reasonId"],
	});

export type CreateReportInput = z.infer<typeof CreateReportSchema>;
