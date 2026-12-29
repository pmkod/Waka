import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { AuthenticatedUser } from "@/core/types/context-variables";

const requireUserAuthentication = new Elysia({
	name: "require-user-authentication",
}).resolve({ as: "scoped" }, ({ headers }) => {
	const userId = headers["x-authenticated-user-id"];
	const sessionId = headers["x-authenticated-session-id"];

	if (!userId || !sessionId) {
		throw new Exception({
			code: ExceptionCodes.unauthorized,
			message: "Unauthorized",
			status: HttpStatus.UNAUTHORIZED.code,
		});
	}

	const authenticatedUser: AuthenticatedUser = {
		id: userId,
		sessionId,
	};

	return { authenticatedUser };
});

export { requireUserAuthentication };
