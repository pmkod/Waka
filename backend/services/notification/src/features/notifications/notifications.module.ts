import { Module } from "@nestjs/common";
import { UserServiceClient } from "@/core/service-clients/user-service.client";
import { InternalNotificationsController } from "./internal-notifications.controller";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";

@Module({
	controllers: [NotificationsController, InternalNotificationsController],
	providers: [NotificationsService, UserServiceClient],
})
export class NotificationsModule {}
