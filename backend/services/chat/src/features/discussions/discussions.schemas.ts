import { z } from "zod";
import {
	DiscussionTypes,
	EditableDiscussionMemberRoles,
} from "./discussions.constants";

export const CreateDiscussionSchema = z.object({
	type: z.enum(DiscussionTypes),
	memberIds: z.array(z.string().min(1)).min(1).max(99),
	name: z.string().trim().min(1).max(100).optional(),
	description: z.string().trim().max(500).optional(),
});

export const UpdateDiscussionSchema = z
	.object({
		name: z.string().trim().min(1).max(100).optional(),
		description: z.string().trim().max(500).nullable().optional(),
	})
	.refine((data) => data.name !== undefined || data.description !== undefined, {
		message: "At least one field must be provided",
	});

export const AddDiscussionMembersSchema = z.object({
	userIds: z.array(z.string().min(1)).min(1).max(50),
});

export const UpdateDiscussionMemberSchema = z
	.object({
		role: z.enum(EditableDiscussionMemberRoles).optional(),
		isBlocked: z.boolean().optional(),
	})
	.refine(
		(data) =>
			[data.role !== undefined, data.isBlocked !== undefined].filter(Boolean)
				.length === 1,
		{ message: "Exactly one member setting must be provided" },
	);

export const MarkDiscussionReadSchema = z.object({
	messageId: z.string().min(1).optional(),
});

export const DiscussionIdParamsSchema = z.object({
	discussionId: z.string().min(1),
});

export const DiscussionMemberParamsSchema = z.object({
	discussionId: z.string().min(1),
	userId: z.string().min(1),
});

export const GetDiscussionsQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(50).optional().default(25),
	cursorActivityAt: z.iso.datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

export const GetDiscussionMediaQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(30),
	cursorCreatedAt: z.iso.datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

export type CreateDiscussionInput = z.infer<typeof CreateDiscussionSchema>;
export type UpdateDiscussionInput = z.infer<typeof UpdateDiscussionSchema>;
export type AddDiscussionMembersInput = z.infer<
	typeof AddDiscussionMembersSchema
>;
export type UpdateDiscussionMemberInput = z.infer<
	typeof UpdateDiscussionMemberSchema
>;
export type MarkDiscussionReadInput = z.infer<typeof MarkDiscussionReadSchema>;
export type DiscussionIdParams = z.infer<typeof DiscussionIdParamsSchema>;
export type DiscussionMemberParams = z.infer<
	typeof DiscussionMemberParamsSchema
>;
export type GetDiscussionsQuery = z.infer<typeof GetDiscussionsQuerySchema>;
export type GetDiscussionMediaQuery = z.infer<
	typeof GetDiscussionMediaQuerySchema
>;
