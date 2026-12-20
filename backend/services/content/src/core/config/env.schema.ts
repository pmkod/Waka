import { z } from "zod";

export const EnvSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	PORT: z.coerce.number().int().positive().default(8002),
	DATABASE_URL: z.string().min(1),
	USER_SERVICE_URL: z.string().default("http://localhost:8001"),
	NOTIFICATION_SERVICE_URL: z.string().default("http://localhost:8004"),
	S3_ENDPOINT: z.string().min(1),
	S3_ACCESS_KEY_ID: z.string().min(1),
	S3_SECRET_ACCESS_KEY: z.string().min(1),
	S3_BUCKET: z.string().min(1),
	S3_PUBLIC_URL: z.string().optional(),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
