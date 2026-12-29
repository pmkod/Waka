import { Elysia } from "elysia";
import type { AuthenticatedUser } from "@/core/types/context-variables";

const setAuthenticatedUser = new Elysia({
	name: "set-authenticated-user",
}).resolve({ as: "scoped" }, ({ headers }) => {
	const userId = headers["x-authenticated-user-id"];
	const sessionId = headers["x-authenticated-session-id"];

	const authenticatedUser: AuthenticatedUser | undefined =
		userId && sessionId ? { id: userId, sessionId } : undefined;

	return { authenticatedUser };
});

export { setAuthenticatedUser };
