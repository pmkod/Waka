import {
	Body,
	Controller,
	HttpCode,
	HttpStatus,
	Post,
	Req,
	UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { NodeRequest } from "@nestjs/platform-node";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { getRequestClientMetadata } from "@/core/functions/request.functions";
import { AuthenticationRoutesTag } from "./authentication.constants";
import {
	type CompleteLoginInput,
	CompleteLoginSchema,
	type CompleteSignupInput,
	CompleteSignupSchema,
	type DoUserVerificationInput,
	DoUserVerificationSchema,
	type LoginInput,
	LoginSchema,
	type NewPasswordInput,
	NewPasswordSchema,
	type PasswordResetInput,
	PasswordResetSchema,
	type ResendUserVerificationCodeInput,
	ResendUserVerificationCodeSchema,
	type SignupInput,
	SignupSchema,
} from "./authentication.validation-schemas";
import { AuthenticationService } from "./authentication.service";

@ApiTags(AuthenticationRoutesTag)
@Controller("user")
export class AuthenticationController {
	constructor(private readonly authenticationService: AuthenticationService) {}

	@Post("signup")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Signup" })
	signup(@Body({ schema: SignupSchema }) body: SignupInput) {
		return this.authenticationService.signup(body);
	}

	@Post("complete-signup")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Complete signup" })
	completeSignup(
		@Body({ schema: CompleteSignupSchema }) body: CompleteSignupInput,
		@Req() req: NodeRequest,
	) {
		return this.authenticationService.completeSignup(
			body,
			getRequestClientMetadata(req),
		);
	}

	@Post("login")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Login" })
	login(@Body({ schema: LoginSchema }) body: LoginInput) {
		return this.authenticationService.login(body);
	}

	@Post("complete-login")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Complete login" })
	completeLogin(
		@Body({ schema: CompleteLoginSchema }) body: CompleteLoginInput,
		@Req() req: NodeRequest,
	) {
		return this.authenticationService.completeLogin(
			body,
			getRequestClientMetadata(req),
		);
	}

	@Post("do-user-verification")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Validate 6-digit verification code" })
	doUserVerification(
		@Body({ schema: DoUserVerificationSchema }) body: DoUserVerificationInput,
	) {
		return this.authenticationService.doUserVerification(body);
	}

	@Post("resend-user-verification-code")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Resend verification code" })
	resendUserVerificationCode(
		@Body({ schema: ResendUserVerificationCodeSchema })
		body: ResendUserVerificationCodeInput,
	) {
		return this.authenticationService.resendUserVerificationCode(body);
	}

	@Post("password-reset")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Request password reset" })
	passwordReset(
		@Body({ schema: PasswordResetSchema }) body: PasswordResetInput,
	) {
		return this.authenticationService.passwordReset(body);
	}

	@Post("new-password")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Set new password after verification" })
	newPassword(
		@Body({ schema: NewPasswordSchema }) body: NewPasswordInput,
		@Req() req: NodeRequest,
	) {
		return this.authenticationService.newPassword(
			body,
			getRequestClientMetadata(req),
		);
	}

	@Post("logout")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: "Logout user" })
	logout(@CurrentUser() authenticatedUser: AuthenticatedUser) {
		return this.authenticationService.logout(
			authenticatedUser.id,
			authenticatedUser.sessionId,
		);
	}
}
