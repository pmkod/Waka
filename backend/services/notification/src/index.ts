import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { Configurations } from "@/core/configurations";
import { Environments } from "@/core/constants/environment.constants";
import { exceptionHandler } from "@/core/exceptions/exception.handler";
import type { RouteSpecs } from "@/core/types/route-specs";
import { notificationsRoutes } from "@/features/notifications/routes";

const healthRouteSpecs = {
	detail: { hide: true },
} satisfies RouteSpecs;

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.use(notificationsRoutes)
	.get(
		"/health",
		() => ({ status: "ok", service: "notification" }),
		healthRouteSpecs,
	);

if (Configurations.environment.nodeEnv === Environments.development) {
	app.use(
		openapi({
			path: "/scalar",
			documentation: {
				info: {
					version: "1.0.0",
					title: "Social Media Notification Service API",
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
