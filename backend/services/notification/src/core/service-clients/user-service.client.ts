import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { KyInstance } from "ky";
import type { EnvConfig } from "@/core/config/env.schema";
import { internalHttpClient } from "../http-clients/internal.http-client";
import { removeDuplicateStrings } from "../utils/array.utils";

export type FetchActiveUsersBatchResponse = {
	users: {
		id: string;
		username: string;
		fullName?: string | null;
		lowQualityProfilePictureFile?: {
			filename: string;
		} | null;
		bestQualityProfilePictureFile?: {
			filename: string;
		} | null;
	}[];
};

@Injectable()
export class UserServiceClient {
	private readonly httpClient: KyInstance;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.httpClient = internalHttpClient.extend({
			prefix: configService.get("USER_SERVICE_URL", { infer: true }),
		});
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

	async updateUnseenNotificationsCount({
		userId,
		delta,
	}: {
		userId: string;
		delta: number;
	}): Promise<void> {
		await this.httpClient.patch(
			`internal/user/update-unseen-notifications-count/${encodeURIComponent(userId)}`,
			{ json: { delta } },
		);
	}

	async resetUnseenNotificationCount(userId: string): Promise<void> {
		await this.httpClient.patch(
			`internal/user/reset-unseen-notification-count/${encodeURIComponent(userId)}`,
		);
	}
}
