import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SessionsRoutesTag } from "../sessions.constants";
import { sessionService } from "../sessions.service";
import { SessionIdParams } from "../sessions.validation-schemas";

const disableSessionRouteSpecs = {
	detail: {
		summary: "Disable a session",
		tags: [SessionsRoutesTag],
	},
	params: SessionIdParams,
} satisfies RouteSpecs;

const disableSessionRoute = new Elysia()
	.use(requireUserAuthentication)
	.patch(
		"/session/disable-session/:sessionId",
		async ({ authenticatedUser, params }) => {
			const existingSession = await sessionService.getSession(params.sessionId);
			if (!existingSession || existingSession.userId !== authenticatedUser.id) {
				throw new Exception({
					code: ExceptionCodes.session_not_found,
					message: "Session not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const session = await sessionService.disableSession(params.sessionId);
			if (!session) {
				throw new Exception({
					code: ExceptionCodes.session_disable_failed,
					message: "Unable to disable session",
					status: HttpStatus.INTERNAL_SERVER_ERROR.code,
				});
			}

			return { session };
		},
		disableSessionRouteSpecs,
	);

export { disableSessionRoute };
