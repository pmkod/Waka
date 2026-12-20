import { z } from "zod";

export const EnvSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	PORT: z.coerce.number().int().positive().default(8004),
	DATABASE_URL: z.string().min(1),
	USER_SERVICE_URL: z.string().default("http://localhost:8001"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
