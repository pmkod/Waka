import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { Configurations } from "@/core/configurations";
import { Environments } from "@/core/constants/environment.constants";
import { exceptionHandler } from "@/core/exceptions/exception.handler";
import type { RouteSpecs } from "@/core/types/route-specs";
import { authenticationRoutes } from "@/features/authentication/routes";
import { searchRoutes } from "@/features/search/routes";
import { userRoutes } from "@/features/user/routes";

const healthRouteSpecs = {
	detail: { hide: true },
} satisfies RouteSpecs;

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.use(authenticationRoutes)
	.use(userRoutes)
	.use(searchRoutes)
	.get("/health", () => ({ status: "ok", service: "user" }), healthRouteSpecs);

if (Configurations.environment.nodeEnv === Environments.development) {
	app.use(
		openapi({
			path: "/scalar",
			documentation: {
				info: {
					version: "1.0.0",
					title: "Social Media User Service API",
				},
			},
		}),
	);
}

export { app };

export default {
	port: Configurations.server.port,
	maxRequestBodySize: Configurations.server.maxRequestBodySize,
	fetch: app.fetch,
};
