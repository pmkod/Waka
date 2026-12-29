import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SessionsRoutesTag } from "../sessions.constants";
import { sessionService } from "../sessions.service";
import { SessionIdParams } from "../sessions.validation-schemas";

const getSessionRouteSpecs = {
	detail: {
		summary: "Get a session",
		tags: [SessionsRoutesTag],
	},
	params: SessionIdParams,
} satisfies RouteSpecs;

const getSessionRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/session/get-session/:sessionId",
		async ({ authenticatedUser, params }) => {
			const session = await sessionService.getSession(params.sessionId);
			if (!session || session.userId !== authenticatedUser.id) {
				throw new Exception({
					code: ExceptionCodes.session_not_found,
					message: "Session not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			return { session };
		},
		getSessionRouteSpecs,
	);

export { getSessionRoute };
