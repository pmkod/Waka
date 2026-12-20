import { Global, Module } from "@nestjs/common";
import { UserServiceClient } from "./service-clients/user-service.client";
import { StorageService } from "./services/storage.service";

@Global()
@Module({
	providers: [UserServiceClient, StorageService],
	exports: [UserServiceClient, StorageService],
})
export class CoreServicesModule {}
