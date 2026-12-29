import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { Configurations } from "@/core/configurations";
import { Environments } from "@/core/constants/environment.constants";
import { getRedis } from "@/core/databases";
import { exceptionHandler } from "@/core/exceptions/exception.handler";
import type { RouteSpecs } from "@/core/types/route-specs";
import { sessionsRoutes } from "@/features/sessions/routes";

const healthRouteSpecs = {
	detail: { hide: true },
} satisfies RouteSpecs;

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.use(sessionsRoutes)
	.get(
		"/health",
		async () => {
			const redis = await getRedis();
			await redis.ping();
			return { status: "ok", service: "session" };
		},
		healthRouteSpecs,
	);

if (Configurations.environment.nodeEnv === Environments.development) {
	app.use(
		openapi({
			path: "/scalar",
			documentation: {
				info: {
					version: "1.0.0",
					title: "Social Media Session Service API",
				},
			},
		}),
	);
}

export { app };

export default {
	port: Configurations.server.port,
	fetch: app.fetch,
};
