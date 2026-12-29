import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { Configurations } from "@/core/configurations";
import { Environments } from "@/core/constants/environment.constants";
import { exceptionHandler } from "@/core/exceptions/exception.handler";
import type { RouteSpecs } from "@/core/types/route-specs";
import { bookmarksRoutes } from "@/features/bookmarks/routes";
import { commentsRoutes } from "@/features/comments/routes";
import { mediaRoutes } from "@/features/media/routes";
import { postsRoutes } from "@/features/posts/routes";

const healthRouteSpecs = {
	detail: { hide: true },
} satisfies RouteSpecs;

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.use(postsRoutes)
	.use(commentsRoutes)
	.use(bookmarksRoutes)
	.use(mediaRoutes)
	.get(
		"/health",
		() => ({ status: "ok", service: "content" }),
		healthRouteSpecs,
	);

if (Configurations.environment.nodeEnv === Environments.development) {
	app.use(
		openapi({
			path: "/scalar",
			documentation: {
				info: {
					version: "1.0.0",
					title: "Social Media Content Service API",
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
