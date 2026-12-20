import {
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
	UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { SessionsRoutesTag } from "./sessions.constants";
import {
	type SessionIdParams,
	SessionIdParamsSchema,
} from "./sessions.validation-schemas";
import { SessionsService } from "./sessions.service";

@ApiTags(SessionsRoutesTag)
@Controller("session")
@UseGuards(AuthGuard)
export class SessionsController {
	constructor(private readonly sessionsService: SessionsService) {}

	@Get("get-all-active-sessions")
	@ApiOperation({ summary: "Get all active sessions for a user" })
	async getAllActiveSessions(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
	) {
		const sessions = await this.sessionsService.getAllActiveSessions(
			authenticatedUser.id,
		);
		return { sessions };
	}

	@Get("get-session/:sessionId")
	@ApiOperation({ summary: "Get a session" })
	async getSession(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: SessionIdParamsSchema }) params: SessionIdParams,
	) {
		const session = await this.sessionsService.getSessionForUser(
			authenticatedUser.id,
			params.sessionId,
		);
		return { session };
	}

	@Patch("disable-session/:sessionId")
	@ApiOperation({ summary: "Disable a session" })
	async disableSession(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: SessionIdParamsSchema }) params: SessionIdParams,
	) {
		const session = await this.sessionsService.disableSessionForUser(
			authenticatedUser.id,
			params.sessionId,
		);
		return { session };
	}

	@Post("logout-other-sessions")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Disable every session except the current one" })
	async logoutOtherSessions(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
	) {
		const disabledCount = await this.sessionsService.disableAllOtherSessions(
			authenticatedUser.id,
			authenticatedUser.sessionId,
		);
		return { disabledCount };
	}
}
