import { z } from "zod";

export const EnvSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	PORT: z.coerce.number().int().positive().default(8006),
	REDIS_URL: z.string().default("redis://localhost:6379/0"),
	REDIS_KEY_PREFIX: z.string().default("social-media"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
