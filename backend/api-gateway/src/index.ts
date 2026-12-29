import { cors } from "@elysiajs/cors";
import { Elysia } from "elysia";
import { Configurations } from "./configurations";
import { HttpStatus } from "./constants/http-status";
import { Exception } from "./exceptions/exception";
import { exceptionHandler } from "./exceptions/exception.handler";
import { verifyAuthorizationHeader } from "./middleware/verify-authorization-header";
import { findRoute, isInternalPath } from "./router";
import { sendTo } from "./send";

const app = new Elysia()
	.onError({ as: "global" }, exceptionHandler)
	.onRequest(({ request }) => {
		const pathname = new URL(request.url).pathname;

		if (isInternalPath(pathname)) {
			throw new Exception({
				message: "Route not found in API Gateway",
				status: HttpStatus.NOT_FOUND.code,
			});
		}
	})
	.use(cors(Configurations.cors))
	.get("/health", () => ({ status: "ok", service: "api-gateway" }))
	.all("*", async ({ request }) => {
		const pathname = new URL(request.url).pathname;

		if (isInternalPath(pathname)) {
			throw new Exception({
				message: "Route not found in API Gateway",
				status: HttpStatus.NOT_FOUND.code,
			});
		}

		const route = findRoute(pathname);
		if (!route) {
			throw new Exception({
				message: "Route not found in API Gateway",
				status: HttpStatus.NOT_FOUND.code,
			});
		}

		const authorizationHeader = request.headers.get("Authorization");
		const authenticatedUser = authorizationHeader
			? (await verifyAuthorizationHeader(authorizationHeader)).authenticatedUser
			: undefined;

		return await sendTo({
			request,
			target: route.target,
			authenticatedUser,
		});
	});

export { app };

export default {
	port: Configurations.server.port,
	maxRequestBodySize: Configurations.server.maxRequestBodySize,
	fetch: app.fetch,
};
