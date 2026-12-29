import { z } from "zod";

const SessionIdSchema = z.string().uuid();
const UserIdSchema = z.string().trim().min(1).max(128);

const CreateSessionRequestBody = z.object({
	userId: UserIdSchema,
	ipAddress: z.string().trim().min(1).max(255).nullable().optional(),
	userAgent: z.string().trim().min(1).max(1024).nullable().optional(),
});

const SessionIdParams = z.object({
	sessionId: SessionIdSchema,
});

const VerifySessionRequestBody = z.object({
	id: SessionIdSchema,
	token: z.string().min(1).max(512),
});

export {
	CreateSessionRequestBody,
	SessionIdParams,
	VerifySessionRequestBody,
};
