import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { KyInstance } from "ky";
import type { EnvConfig } from "@/core/config/env.schema";
import { internalHttpClient } from "../http-clients/internal.http-client";

export type Session = {
	id: string;
	token: string;
};

export type CreateSessionInput = {
	userId: string;
	ipAddress: string | null;
	userAgent: string | null;
};

export type CreateSessionResponse = {
	session: Session;
};

export type DisableSessionInput = {
	userId: string;
	sessionId: string;
};

@Injectable()
export class SessionServiceClient {
	private readonly httpClient: KyInstance;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.httpClient = internalHttpClient.extend({
			prefix: configService.get("SESSION_SERVICE_URL", { infer: true }),
		});
	}

	async createSession(
		input: CreateSessionInput,
	): Promise<CreateSessionResponse> {
		return await this.httpClient
			.post("internal/session/create-session", { json: input })
			.json<CreateSessionResponse>();
	}

	async disableSession({
		userId,
		sessionId,
	}: DisableSessionInput): Promise<void> {
		await this.httpClient.patch(
			`session/disable-session/${encodeURIComponent(sessionId)}`,
			{
				headers: {
					"X-Authenticated-User-Id": userId,
					"X-Authenticated-Session-Id": sessionId,
				},
			},
		);
	}
}
