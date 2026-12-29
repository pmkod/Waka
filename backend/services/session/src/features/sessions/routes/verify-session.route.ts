import { Elysia } from "elysia";
import type { RouteSpecs } from "@/core/types/route-specs";
import { sessionService } from "../sessions.service";
import { VerifySessionRequestBody } from "../sessions.validation-schemas";

const verifySessionRouteSpecs = {
	detail: { hide: true },
	body: VerifySessionRequestBody,
} satisfies RouteSpecs;

const verifySessionRoute = new Elysia().post(
	"/internal/session/verify-session",
	async ({ body }) => {
		const session = await sessionService.verifySession(body);

		return { session };
	},
	verifySessionRouteSpecs,
);

export { verifySessionRoute };
