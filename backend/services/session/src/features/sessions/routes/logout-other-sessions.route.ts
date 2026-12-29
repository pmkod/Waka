import { Elysia } from "elysia";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SessionsRoutesTag } from "../sessions.constants";
import { sessionService } from "../sessions.service";

const logoutOtherSessionsRouteSpecs = {
	detail: {
		summary: "Disable every session except the current one",
		tags: [SessionsRoutesTag],
	},
} satisfies RouteSpecs;

const logoutOtherSessionsRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/session/logout-other-sessions",
		async ({ authenticatedUser }) => {
			const disabledCount = await sessionService.disableAllOtherSessions(
				authenticatedUser.id,
				authenticatedUser.sessionId,
			);

			return { disabledCount };
		},
		logoutOtherSessionsRouteSpecs,
	);

export { logoutOtherSessionsRoute };
