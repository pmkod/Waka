import { Module } from "@nestjs/common";
import { AuthenticationController } from "./authentication.controller";
import { AuthenticationService } from "./authentication.service";
import { UserVerificationService } from "./user-verification.service";

@Module({
	controllers: [AuthenticationController],
	providers: [AuthenticationService, UserVerificationService],
	exports: [UserVerificationService],
})
export class AuthenticationModule {}
