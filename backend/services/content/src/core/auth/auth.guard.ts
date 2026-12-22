import {
	type CanActivate,
	type ExecutionContext,
	HttpStatus,
	Injectable,
} from "@nestjs/common";
import type { NodeRequest } from "@nestjs/platform-node";
import { AppException } from "../exceptions/app.exception";
import { ExceptionCodes } from "../exceptions/exception.codes";
import type { AuthenticatedUser } from "./authenticated-user.type";

export const AUTHENTICATED_USER_ID_HEADER = "x-authenticated-user-id";

export type AuthenticatedRequest = NodeRequest & {
	authenticatedUser?: AuthenticatedUser;
};

export function extractAuthenticatedUser(
	request: NodeRequest,
): AuthenticatedUser | undefined {
	const headerValue = request.headers[AUTHENTICATED_USER_ID_HEADER];
	const userId = Array.isArray(headerValue) ? headerValue[0] : headerValue;

	if (!userId) {
		return undefined;
	}

	return { id: userId };
}

@Injectable()
export class AuthGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
		const authenticatedUser = extractAuthenticatedUser(request);

		if (!authenticatedUser) {
			throw new AppException({
				code: ExceptionCodes.unauthorized,
				message: "Unauthorized",
				status: HttpStatus.UNAUTHORIZED,
			});
		}

		request.authenticatedUser = authenticatedUser;
		return true;
	}
}
