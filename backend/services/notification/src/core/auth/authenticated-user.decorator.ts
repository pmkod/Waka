import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import {
	type AuthenticatedRequest,
	extractAuthenticatedUser,
} from "./auth.guard";
import type { AuthenticatedUser } from "./authenticated-user.type";

export const CurrentUser = createParamDecorator(
	(_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
		const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
		return request.authenticatedUser ?? extractAuthenticatedUser(request);
	},
);
