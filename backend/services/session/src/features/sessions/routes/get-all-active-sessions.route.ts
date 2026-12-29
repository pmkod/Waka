import { Elysia } from "elysia";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SessionsRoutesTag } from "../sessions.constants";
import { sessionService } from "../sessions.service";

const getAllActiveSessionsRouteSpecs = {
	detail: {
		summary: "Get all active sessions for a user",
		tags: [SessionsRoutesTag],
	},
} satisfies RouteSpecs;

const getAllActiveSessionsRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/session/get-all-active-sessions",
		async ({ authenticatedUser }) => {
			const sessions = await sessionService.getAllActiveSessions(
				authenticatedUser.id,
			);

			return { sessions };
		},
		getAllActiveSessionsRouteSpecs,
	);

export { getAllActiveSessionsRoute };
