import { Global, Module } from "@nestjs/common";
import { NotificationServiceClient } from "./service-clients/notification-service.client";
import { SessionServiceClient } from "./service-clients/session-service.client";
import { MailService } from "./services/mail.service";
import { StorageService } from "./services/storage.service";

@Global()
@Module({
	providers: [
		MailService,
		StorageService,
		NotificationServiceClient,
		SessionServiceClient,
	],
	exports: [
		MailService,
		StorageService,
		NotificationServiceClient,
		SessionServiceClient,
	],
})
export class CoreServicesModule {}
