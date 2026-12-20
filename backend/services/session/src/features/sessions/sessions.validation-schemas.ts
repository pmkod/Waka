import { z } from "zod";

export const SessionIdSchema = z.string().uuid();
const UserIdSchema = z.string().trim().min(1).max(128);

export const CreateSessionSchema = z.object({
	userId: UserIdSchema,
	ipAddress: z.string().trim().min(1).max(255).nullable().optional(),
	userAgent: z.string().trim().min(1).max(1024).nullable().optional(),
});

export const SessionIdParamsSchema = z.object({
	sessionId: SessionIdSchema,
});

export const VerifySessionSchema = z.object({
	id: SessionIdSchema,
	token: z.string().min(1).max(512),
});

export type SessionId = z.infer<typeof SessionIdSchema>;
export type CreateSessionBody = z.infer<typeof CreateSessionSchema>;
export type SessionIdParams = z.infer<typeof SessionIdParamsSchema>;
export type VerifySessionBody = z.infer<typeof VerifySessionSchema>;
