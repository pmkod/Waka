import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import type { RouteSpecs } from "@/core/types/route-specs";
import { sessionService } from "../sessions.service";
import { CreateSessionRequestBody } from "../sessions.validation-schemas";

const normalizeHeader = (value: string | undefined, maxLength: number) => {
	const normalizedValue = value?.trim();
	return normalizedValue ? normalizedValue.slice(0, maxLength) : null;
};

const createSessionRouteSpecs = {
	detail: { hide: true },
	body: CreateSessionRequestBody,
} satisfies RouteSpecs;

const createSessionRoute = new Elysia().post(
	"/internal/session/create-session",
	async ({ body, headers, set }) => {
		const forwardedIpAddress = headers["x-forwarded-for"]?.split(",")[0];
		const session = await sessionService.createSession({
			userId: body.userId,
			ipAddress:
				body.ipAddress ??
				normalizeHeader(forwardedIpAddress ?? headers["x-real-ip"], 255),
			userAgent:
				body.userAgent ?? normalizeHeader(headers["user-agent"], 1024),
		});

		set.status = HttpStatus.CREATED.code;
		return { session };
	},
	createSessionRouteSpecs,
);

export { createSessionRoute };
