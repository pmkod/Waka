import { Global, Module } from "@nestjs/common";
import { NotificationServiceClient } from "./service-clients/notification-service.client";
import { UserServiceClient } from "./service-clients/user-service.client";
import { StorageService } from "./services/storage.service";

@Global()
@Module({
	providers: [StorageService, UserServiceClient, NotificationServiceClient],
	exports: [StorageService, UserServiceClient, NotificationServiceClient],
})
export class CoreServicesModule {}
