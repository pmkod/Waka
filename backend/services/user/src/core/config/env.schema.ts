import { z } from "zod";

export const EnvSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	PORT: z.coerce.number().int().positive().default(8001),
	DATABASE_URL: z.string().min(1),
	NOTIFICATION_SERVICE_URL: z.string().default("http://localhost:8004"),
	SESSION_SERVICE_URL: z.string().default("http://localhost:8006"),
	S3_ENDPOINT: z.string().default("http://localhost:9000"),
	S3_ACCESS_KEY_ID: z.string().default("minioadmin"),
	S3_SECRET_ACCESS_KEY: z.string().default("minioadmin"),
	S3_BUCKET: z.string().default("social-media-project"),
	S3_PUBLIC_URL: z
		.string()
		.default("http://localhost:9000/social-media-project"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
