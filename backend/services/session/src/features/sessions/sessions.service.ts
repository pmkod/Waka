import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvConfig } from "@/core/config/env.schema";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { RedisService } from "@/core/redis/redis.service";
import {
	generateSessionToken,
	hashSessionToken,
	sessionTokenMatchesHash,
} from "./sessions.functions";
import type { Session } from "./sessions.types";

type StoredSession = Session & {
	tokenHash: string;
};

export type CreateSessionInput = Pick<
	Session,
	"userId" | "ipAddress" | "userAgent"
>;
export type VerifySessionInput = Pick<Session, "id"> & { token: string };

const toStoredSession = (
	values: Record<string, string>,
): StoredSession | null => {
	if (
		!values.id ||
		!values.tokenHash ||
		!values.userId ||
		!values.createdAt
	) {
		return null;
	}

	return {
		id: values.id,
		tokenHash: values.tokenHash,
		active: values.active === "1",
		logoutAt: values.logoutAt || null,
		userId: values.userId,
		ipAddress: values.ipAddress || null,
		userAgent: values.userAgent || null,
		createdAt: values.createdAt,
	};
};

const toSession = ({ tokenHash: _tokenHash, ...session }: StoredSession) =>
	session;

@Injectable()
export class SessionsService {
	private readonly keyPrefix: string;

	constructor(
		private readonly redisService: RedisService,
		configService: ConfigService<EnvConfig, true>,
	) {
		this.keyPrefix = configService.get("REDIS_KEY_PREFIX", { infer: true });
	}

	private sessionKey(sessionId: string) {
		return `${this.keyPrefix}:session:${sessionId}`;
	}

	private activeSessionsKey(userId: string) {
		return `${this.keyPrefix}:user:${userId}:active-sessions`;
	}

	private async getStoredSession(id: string): Promise<StoredSession | null> {
		const client = await this.redisService.getClient();
		const values = await client.hGetAll(this.sessionKey(id));
		return toStoredSession(values);
	}

	async createSession(
		input: CreateSessionInput,
	): Promise<Session & { token: string }> {
		const client = await this.redisService.getClient();
		const id = crypto.randomUUID();
		const token = generateSessionToken();
		const createdAt = new Date().toISOString();
		const storedSession: StoredSession = {
			id,
			tokenHash: hashSessionToken(token),
			active: true,
			logoutAt: null,
			userId: input.userId,
			ipAddress: input.ipAddress,
			userAgent: input.userAgent,
			createdAt,
		};

		await client
			.multi()
			.hSet(this.sessionKey(id), {
				id: storedSession.id,
				tokenHash: storedSession.tokenHash,
				active: "1",
				logoutAt: "",
				userId: storedSession.userId,
				ipAddress: storedSession.ipAddress ?? "",
				userAgent: storedSession.userAgent ?? "",
				createdAt: storedSession.createdAt,
			})
			.sAdd(this.activeSessionsKey(input.userId), id)
			.exec();

		return { ...toSession(storedSession), token };
	}

	async getSession(id: string): Promise<Session | null> {
		const session = await this.getStoredSession(id);
		return session ? toSession(session) : null;
	}

	async getSessionForUser(userId: string, sessionId: string): Promise<Session> {
		const session = await this.getSession(sessionId);
		if (!session || session.userId !== userId) {
			throw new AppException({
				code: ExceptionCodes.session_not_found,
				message: "Session not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		return session;
	}

	async getAllActiveSessions(userId: string): Promise<Session[]> {
		const client = await this.redisService.getClient();
		const indexKey = this.activeSessionsKey(userId);
		const sessionIds = await client.sMembers(indexKey);
		if (sessionIds.length === 0) return [];

		const storedSessions = await Promise.all(
			sessionIds.map((id) => this.getStoredSession(id)),
		);
		const staleSessionIds: string[] = [];
		const sessions: Session[] = [];

		for (const [index, storedSession] of storedSessions.entries()) {
			if (
				!storedSession ||
				!storedSession.active ||
				storedSession.userId !== userId
			) {
				const staleSessionId = sessionIds[index];
				if (staleSessionId) staleSessionIds.push(staleSessionId);
				continue;
			}

			sessions.push(toSession(storedSession));
		}

		if (staleSessionIds.length > 0) {
			await client.sRem(indexKey, staleSessionIds);
		}

		return sessions.sort((left, right) =>
			right.createdAt.localeCompare(left.createdAt),
		);
	}

	async disableSession(id: string): Promise<Session | null> {
		const storedSession = await this.getStoredSession(id);
		if (!storedSession) return null;
		if (!storedSession.active) return toSession(storedSession);

		const client = await this.redisService.getClient();
		const logoutAt = new Date().toISOString();
		await client
			.multi()
			.hSet(this.sessionKey(id), { active: "0", logoutAt })
			.sRem(this.activeSessionsKey(storedSession.userId), id)
			.exec();

		return toSession({ ...storedSession, active: false, logoutAt });
	}

	async disableSessionForUser(
		userId: string,
		sessionId: string,
	): Promise<Session> {
		const existingSession = await this.getSession(sessionId);
		if (!existingSession || existingSession.userId !== userId) {
			throw new AppException({
				code: ExceptionCodes.session_not_found,
				message: "Session not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const session = await this.disableSession(sessionId);
		if (!session) {
			throw new AppException({
				code: ExceptionCodes.session_disable_failed,
				message: "Unable to disable session",
				status: HttpStatus.INTERNAL_SERVER_ERROR,
			});
		}

		return session;
	}

	async disableAllOtherSessions(
		userId: string,
		currentSessionId: string,
	): Promise<number> {
		const sessions = await this.getAllActiveSessions(userId);
		const otherSessions = sessions.filter(
			(session) => session.id !== currentSessionId,
		);
		if (otherSessions.length === 0) return 0;

		const client = await this.redisService.getClient();
		const logoutAt = new Date().toISOString();
		const transaction = client.multi();
		for (const session of otherSessions) {
			transaction.hSet(this.sessionKey(session.id), { active: "0", logoutAt });
			transaction.sRem(this.activeSessionsKey(userId), session.id);
		}
		await transaction.exec();

		return otherSessions.length;
	}

	async verifySession({ id, token }: VerifySessionInput): Promise<Session> {
		const storedSession = await this.getStoredSession(id);
		if (
			!storedSession ||
			!storedSession.active ||
			!sessionTokenMatchesHash(token, storedSession.tokenHash)
		) {
			throw new AppException({
				message: "Invalid or inactive session",
				status: HttpStatus.UNAUTHORIZED,
			});
		}

		return toSession(storedSession);
	}
}
