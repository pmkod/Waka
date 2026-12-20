import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SessionsRoutesTag } from "./sessions.constants";
import {
	type CreateSessionBody,
	CreateSessionSchema,
	type VerifySessionBody,
	VerifySessionSchema,
} from "./sessions.validation-schemas";
import { SessionsService } from "./sessions.service";

const normalizeHeader = (value: string | undefined, maxLength: number) => {
	const normalizedValue = value?.trim();
	return normalizedValue ? normalizedValue.slice(0, maxLength) : null;
};

@ApiTags(SessionsRoutesTag)
@Controller("internal/session")
export class InternalSessionsController {
	constructor(private readonly sessionsService: SessionsService) {}

	@Post("create-session")
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Create a session from a trusted service" })
	async createSession(
		@Body({ schema: CreateSessionSchema }) data: CreateSessionBody,
		@Headers("x-forwarded-for") forwardedFor?: string,
		@Headers("x-real-ip") realIp?: string,
		@Headers("user-agent") userAgentHeader?: string,
	) {
		const forwardedIpAddress = forwardedFor?.split(",")[0];
		const session = await this.sessionsService.createSession({
			userId: data.userId,
			ipAddress:
				data.ipAddress ??
				normalizeHeader(forwardedIpAddress ?? realIp, 255),
			userAgent: data.userAgent ?? normalizeHeader(userAgentHeader, 1024),
		});

		return { session };
	}

	@Post("verify-session")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Verify active session credentials" })
	async verifySession(
		@Body({ schema: VerifySessionSchema }) data: VerifySessionBody,
	) {
		const session = await this.sessionsService.verifySession(data);
		return { session };
	}
}
