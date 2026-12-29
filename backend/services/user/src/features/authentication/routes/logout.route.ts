import { Elysia } from "elysia";
import { sessionServiceClient } from "@/core/service-clients/session-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { AuthenticationRoutesTag } from "../authentication.constants";
import { requireUserAuthentication } from "../middlewares/require-user-authentication.middleware";

const logoutRouteSpecs = {
	detail: {
		summary: "Logout user",
		tags: [AuthenticationRoutesTag],
	},
} satisfies RouteSpecs;

const logoutRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/user/logout",
		async ({ authenticatedUser }) => {
			await sessionServiceClient.disableSession({
				userId: authenticatedUser.id,
				sessionId: authenticatedUser.sessionId,
			});

			return { message: "Logged out successfully" };
		},
		logoutRouteSpecs,
	);

export { logoutRoute };
