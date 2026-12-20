import { Module } from "@nestjs/common";
import { AuthenticationModule } from "@/features/authentication/authentication.module";
import { InternalUserController } from "./internal-user.controller";
import { BlockRelationshipsService } from "./services/block-relationships.service";
import { ProfileMediaCompressionService } from "./services/profile-media-compression.service";
import { UserController } from "./user.controller";
import { UserService } from "./user.service";

@Module({
	imports: [AuthenticationModule],
	controllers: [UserController, InternalUserController],
	providers: [
		UserService,
		BlockRelationshipsService,
		ProfileMediaCompressionService,
	],
})
export class UserModule {}
