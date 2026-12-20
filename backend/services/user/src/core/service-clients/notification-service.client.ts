import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { KyInstance } from "ky";
import type { EnvConfig } from "@/core/config/env.schema";
import type { NotificationEventType } from "../../../../../shared/notification.constants";
import { NotificationEventTypes } from "../../../../../shared/notification.constants";
import { NotificationGroupKeyBuilder } from "../../../../../shared/notification-group-key.builder";
import { internalHttpClient } from "../http-clients/internal.http-client";

export type CreateNotificationInput = {
	recipientId: string;
	initiatorId: string;
	eventType: NotificationEventType;
	targetId?: string;
	groupKey: string;
};

export type RemoveNotificationInput = {
	eventType: NotificationEventType;
	recipientId: string;
	initiatorId: string;
	targetId?: string;
	groupKey: string;
};

@Injectable()
export class NotificationServiceClient {
	private readonly logger = new Logger(NotificationServiceClient.name);
	private readonly httpClient: KyInstance;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.httpClient = internalHttpClient.extend({
			prefix: configService.get("NOTIFICATION_SERVICE_URL", { infer: true }),
		});
	}

	async createNotification(data: CreateNotificationInput): Promise<void> {
		try {
			await this.httpClient.post("internal/notification/create-notification", {
				json: data,
			});
		} catch (error) {
			this.logger.error("Failed to create notification:", error);
		}
	}

	async removeNotification(data: RemoveNotificationInput): Promise<void> {
		try {
			await this.httpClient.post("internal/notification/remove-notification", {
				json: data,
			});
		} catch (error) {
			this.logger.error("Failed to remove notification:", error);
		}
	}
}

export { NotificationEventTypes, NotificationGroupKeyBuilder };
