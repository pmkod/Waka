import { z } from "zod";

export const EnvSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	PORT: z.coerce.number().int().positive().default(8005),
	DATABASE_URL: z.string().min(1),
	USER_SERVICE_URL: z.string().default("http://localhost:8001"),
	S3_ENDPOINT: z.string().min(1),
	S3_ACCESS_KEY_ID: z.string().min(1),
	S3_SECRET_ACCESS_KEY: z.string().min(1),
	S3_DISCUSSION_BUCKET: z.string().default("social-media-project-discussion"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
