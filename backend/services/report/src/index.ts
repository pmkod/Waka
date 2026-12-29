import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { Configurations } from "@/core/configurations";
import { Environments } from "@/core/constants/environment.constants";
import { exceptionHandler } from "@/core/exceptions/exception.handler";
import type { RouteSpecs } from "@/core/types/route-specs";
import { reportReasonsRoutes } from "@/features/report-reasons/routes";
import { reportsRoutes } from "@/features/reports/routes";

const healthRouteSpecs = {
	detail: { hide: true },
} satisfies RouteSpecs;

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.use(reportReasonsRoutes)
	.use(reportsRoutes)
	.get("/health", () => ({ status: "ok", service: "report" }), healthRouteSpecs);

if (Configurations.environment.nodeEnv === Environments.development) {
	app.use(
		openapi({
			path: "/scalar",
			documentation: {
				info: {
					version: "1.0.0",
					title: "Social Media Report Service API",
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
