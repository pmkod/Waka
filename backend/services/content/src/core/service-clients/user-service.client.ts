import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { KyInstance } from "ky";
import type { EnvConfig } from "@/core/config/env.schema";
import { internalHttpClient } from "../http-clients/internal.http-client";
import { removeDuplicateStrings } from "../utils/array.utils";

export type UserProfileFileDto = {
	filename: string;
};

export type ActiveUserDto = {
	id: string;
	username: string;
	fullName?: string | null;
	lowQualityProfilePictureFile?: UserProfileFileDto | null;
	bestQualityProfilePictureFile?: UserProfileFileDto | null;
};

export type FetchActiveUsersBatchResponse = {
	users: ActiveUserDto[];
};

export type FetchActiveUserResponse = {
	user: ActiveUserDto | null;
};

export type BlockRelationshipIdsDto = {
	blockedUserIds: string[];
	blockedByUserIds: string[];
};

@Injectable()
export class UserServiceClient {
	private readonly httpClient: KyInstance;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.httpClient = internalHttpClient.extend({
			prefix: configService.get("USER_SERVICE_URL", { infer: true }),
		});
	}

	async fetchActiveUser(userId: string): Promise<FetchActiveUserResponse> {
		return await this.httpClient
			.get(`internal/user/get-active-user/${encodeURIComponent(userId)}`)
			.json<FetchActiveUserResponse>();
	}

	async fetchActiveUsersBatch(
		userIds: string[],
	): Promise<FetchActiveUsersBatchResponse> {
		const uniqueUserIds = removeDuplicateStrings(userIds);
		if (uniqueUserIds.length === 0) {
			return { users: [] };
		}

		return await this.httpClient
			.post("internal/user/get-active-users-batch", {
				json: { userIds: uniqueUserIds },
			})
			.json<FetchActiveUsersBatchResponse>();
	}

	async checkBlockRelationships(
		userId: string,
		otherUserIds: string[],
	): Promise<BlockRelationshipIdsDto> {
		const uniqueOtherUserIds = removeDuplicateStrings(otherUserIds);
		if (uniqueOtherUserIds.length === 0) {
			return { blockedUserIds: [], blockedByUserIds: [] };
		}

		return await this.httpClient
			.post("internal/user/check-block-relationships", {
				json: { userId, otherUserIds: uniqueOtherUserIds },
			})
			.json<BlockRelationshipIdsDto>();
	}

	async fetchFollowingIds(userId: string) {
		return await this.httpClient
			.get(`internal/user/get-following-ids/${encodeURIComponent(userId)}`)
			.json<{ userIds: string[] }>();
	}

	async updatePostCount({
		userId,
		delta,
	}: {
		userId: string;
		delta: -1 | 1;
	}): Promise<void> {
		await this.httpClient.patch(
			`internal/user/update-post-count/${encodeURIComponent(userId)}`,
			{ json: { delta } },
		);
	}
}
