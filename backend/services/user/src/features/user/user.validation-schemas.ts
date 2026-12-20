import { z } from "zod";
import { ProfileMediaLimits, ProfileMediaMimeTypes } from "./user.constants";

export const UpdateProfileBodySchema = z.object({
	username: z.string().trim().min(3).max(50),
	fullName: z.string().trim().min(1).max(100),
	bio: z.string().max(280).optional(),
	removeProfilePicture: z.enum(["true", "false"]).optional(),
	removeCoverPicture: z.enum(["true", "false"]).optional(),
});

export const ProfilePictureFileSchema = z.object({
	originalname: z.string(),
	mimetype: z.enum(ProfileMediaMimeTypes),
	size: z.number().int().min(1).max(ProfileMediaLimits.profilePictureMaxBytes),
	buffer: z.instanceof(Buffer),
});

export const CoverPictureFileSchema = z.object({
	originalname: z.string(),
	mimetype: z.enum(ProfileMediaMimeTypes),
	size: z.number().int().min(1).max(ProfileMediaLimits.coverPictureMaxBytes),
	buffer: z.instanceof(Buffer),
});

export const ChangePasswordSchema = z.object({
	currentPassword: z.string().min(1),
	newPassword: z.string().min(8),
});

export const RequestEmailChangeSchema = z.object({
	newEmail: z.string().trim().pipe(z.email()),
});

export const CompleteEmailChangeSchema = z.object({
	userVerification: z.object({
		id: z.string(),
		token: z.string(),
	}),
});

export const UserIdParamsSchema = z.object({
	userId: z.string().min(1),
});

export const IdParamsSchema = z.object({
	id: z.string().min(1),
});

export const UsernameParamsSchema = z.object({
	username: z.string().min(1),
});

export const CursorPaginationStringLimitQuerySchema = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("20"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const FollowSuggestionsQuerySchema = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("10"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const SearchUsersQuerySchema = z
	.object({
		q: z.string().trim().min(1).max(100),
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.string().optional().default("5"),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const UserConnectionsQuerySchema = z
	.object({
		cursorId: z.string().min(1).optional(),
		cursorCreatedAt: z.iso.datetime().optional(),
		limit: z.coerce.number().positive().optional().default(20),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export const GetActiveUsersBatchSchema = z.object({
	userIds: z
		.array(z.string().min(1))
		.describe("List of active user IDs to retrieve"),
});

export const CheckBlockRelationshipsSchema = z.object({
	userId: z.string().min(1),
	otherUserIds: z.array(z.string().min(1)).min(1),
});

export const UpdatePostCountSchema = z.object({
	delta: z.number().int().min(-1).max(1),
});

export const UpdateUnseenNotificationsCountSchema = z.object({
	delta: z.number().int(),
});

export type UpdateProfileBody = z.infer<typeof UpdateProfileBodySchema>;
export type ProfilePictureFile = z.infer<typeof ProfilePictureFileSchema>;
export type CoverPictureFile = z.infer<typeof CoverPictureFileSchema>;
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;
export type RequestEmailChangeInput = z.infer<typeof RequestEmailChangeSchema>;
export type CompleteEmailChangeInput = z.infer<
	typeof CompleteEmailChangeSchema
>;
export type UserIdParams = z.infer<typeof UserIdParamsSchema>;
export type IdParams = z.infer<typeof IdParamsSchema>;
export type UsernameParams = z.infer<typeof UsernameParamsSchema>;
export type CursorPaginationStringLimitQuery = z.infer<
	typeof CursorPaginationStringLimitQuerySchema
>;
export type FollowSuggestionsQuery = z.infer<
	typeof FollowSuggestionsQuerySchema
>;
export type SearchUsersQuery = z.infer<typeof SearchUsersQuerySchema>;
export type UserConnectionsQuery = z.infer<typeof UserConnectionsQuerySchema>;
export type GetActiveUsersBatchInput = z.infer<
	typeof GetActiveUsersBatchSchema
>;
export type CheckBlockRelationshipsInput = z.infer<
	typeof CheckBlockRelationshipsSchema
>;
export type UpdatePostCountInput = z.infer<typeof UpdatePostCountSchema>;
export type UpdateUnseenNotificationsCountInput = z.infer<
	typeof UpdateUnseenNotificationsCountSchema
>;
