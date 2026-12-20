import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";
import { SessionServiceClient } from "@/core/service-clients/session-service.client";
import { MailService } from "@/core/services/mail.service";
import {
	MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL,
	MAXIMUM_NUMBER_OF_FAILED_ATTEMPTS,
	UserVerificationGoals,
} from "./authentication.constants";
import {
	comparePasswordToHash,
	compareUserVerificationCodeToHash,
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashPassword,
	hashUserVerificationCode,
	isUserVerificationExpired,
} from "./authentication.functions";
import type {
	CompleteLoginInput,
	CompleteSignupInput,
	DoUserVerificationInput,
	LoginInput,
	NewPasswordInput,
	PasswordResetInput,
	ResendUserVerificationCodeInput,
	SignupInput,
} from "./authentication.validation-schemas";
import { UserVerificationService } from "./user-verification.service";

type ClientMetadata = {
	ipAddress: string | null;
	userAgent: string | null;
};

@Injectable()
export class AuthenticationService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly mailService: MailService,
		private readonly sessionServiceClient: SessionServiceClient,
		private readonly userVerificationService: UserVerificationService,
	) {}

	async signup({ email, password, fullName }: SignupInput) {
		const existingUser = await this.prisma.user.findFirst({
			where: { email },
		});
		if (existingUser !== null) {
			throw new AppException({
				code: ExceptionCodes.email_already_exists,
				message: "An account with this email address already exists.",
				status: HttpStatus.CONFLICT,
			});
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const passwordHash = await hashPassword(password);
		const codeHash = await hashUserVerificationCode(code);

		const userVerification = await this.prisma.userVerification.create({
			data: {
				email,
				fullName,
				password: passwordHash,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.signup,
			},
			select: { id: true, token: true },
		});

		await this.mailService.sendMail({
			receiver: email,
			subject: "User verification",
			content: `Your validation code is ${code}`,
		});

		return { userVerification };
	}

	async completeSignup(
		{ userVerification, username }: CompleteSignupInput,
		metadata: ClientMetadata,
	) {
		const verificationInDb =
			await this.userVerificationService.verifyIfUserVerificationCompleted({
				id: userVerification.id,
				token: userVerification.token,
				goal: UserVerificationGoals.signup,
			});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (!verificationInDb.email || !verificationInDb.password) {
			throw new AppException({
				code: ExceptionCodes.invalid_verification_data,
				message: "Invalid verification data",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const existingUsernameUser = await this.prisma.user.findFirst({
			where: { username },
		});
		if (existingUsernameUser !== null) {
			throw new AppException({
				code: ExceptionCodes.username_already_exists,
				message: "An account with this username already exists",
				status: HttpStatus.CONFLICT,
			});
		}

		const user = await this.prisma.user.create({
			data: {
				email: verificationInDb.email,
				username,
				fullName: verificationInDb.fullName,
				password: verificationInDb.password,
			},
		});

		const { session } = await this.sessionServiceClient.createSession({
			userId: user.id,
			ipAddress: metadata.ipAddress,
			userAgent: metadata.userAgent,
		});

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: {
				goalAchievedAt: new Date(),
				userId: user.id,
			},
		});

		return { session };
	}

	async login({ emailOrUsername, password }: LoginInput) {
		const user = await this.prisma.user.findFirst({
			where: {
				OR: [{ email: emailOrUsername }, { username: emailOrUsername }],
				active: true,
			},
		});

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.incorrect_email_or_password,
				message: "Invalid email/username or password. Please try again",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const isPasswordValid = await comparePasswordToHash({
			password,
			hash: user.password,
		});

		if (!isPasswordValid) {
			throw new AppException({
				code: ExceptionCodes.incorrect_email_or_password,
				message: "Invalid email/username or password. Please try again",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const codeHash = await hashUserVerificationCode(code);

		const userVerification = await this.prisma.userVerification.create({
			data: {
				email: user.email,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.login,
				userId: user.id,
			},
			select: { id: true, token: true },
		});

		await this.mailService.sendMail({
			receiver: user.email,
			subject: "User verification",
			content: `Your validation code is ${code}`,
		});

		return { userVerification };
	}

	async completeLogin(
		{ userVerification }: CompleteLoginInput,
		metadata: ClientMetadata,
	) {
		const verificationInDb =
			await this.userVerificationService.verifyIfUserVerificationCompleted({
				id: userVerification.id,
				token: userVerification.token,
				goal: UserVerificationGoals.login,
			});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (!verificationInDb.userId) {
			throw new AppException({
				message: "User ID missing from verification",
				status: HttpStatus.INTERNAL_SERVER_ERROR,
			});
		}

		const user = await this.prisma.user.findUniqueOrThrow({
			where: { id: verificationInDb.userId, active: true },
		});

		const { session } = await this.sessionServiceClient.createSession({
			userId: user.id,
			ipAddress: metadata.ipAddress,
			userAgent: metadata.userAgent,
		});

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: { goalAchievedAt: new Date() },
		});

		return { session };
	}

	async doUserVerification({ userVerification }: DoUserVerificationInput) {
		const verificationInDb = await this.prisma.userVerification.findFirst({
			where: {
				id: userVerification.id,
				token: userVerification.token,
				disabledAt: null,
			},
		});

		if (!verificationInDb) {
			throw new AppException({
				code: ExceptionCodes.verification_not_found_or_expired,
				message: "Verification attempt not found or expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (
			verificationInDb.numberOfFailedAttempts >=
			MAXIMUM_NUMBER_OF_FAILED_ATTEMPTS
		) {
			await this.prisma.userVerification.update({
				where: { id: verificationInDb.id },
				data: { disabledAt: new Date() },
			});
			throw new AppException({
				code: ExceptionCodes.verification_attempts_limit_reached,
				message: `Vous avez atteint le nombre maximal de tentatives (${MAXIMUM_NUMBER_OF_FAILED_ATTEMPTS}).`,
				status: HttpStatus.TOO_MANY_REQUESTS,
			});
		}

		const isCodeValid = await compareUserVerificationCodeToHash({
			code: userVerification.code,
			hash: verificationInDb.code ?? "",
		});

		if (!isCodeValid) {
			await this.prisma.userVerification.update({
				where: { id: verificationInDb.id },
				data: { numberOfFailedAttempts: { increment: 1 } },
			});
			throw new AppException({
				code: ExceptionCodes.invalid_verification_code,
				message: "Invalid verification code. Please try again.",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: { verifiedAt: new Date() },
		});

		return { message: "User verified successfully" };
	}

	async resendUserVerificationCode({
		userVerification,
	}: ResendUserVerificationCodeInput) {
		const verificationInDb = await this.prisma.userVerification.findFirst({
			where: {
				id: userVerification.id,
				token: userVerification.token,
				disabledAt: null,
			},
		});

		if (!verificationInDb || !verificationInDb.email) {
			throw new AppException({
				code: ExceptionCodes.verification_not_found_or_expired,
				message: "Verification attempt not found or expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (
			verificationInDb.numberOfCodeTransfersViaEmail >=
			MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL
		) {
			throw new AppException({
				code: ExceptionCodes.verification_code_resends_limit_reached,
				message: `Vous avez atteint le nombre maximal de renvois de code (${MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL}).`,
				status: HttpStatus.TOO_MANY_REQUESTS,
			});
		}

		const newCode = generateUserVerificationCode();
		const newCodeHash = await hashUserVerificationCode(newCode);

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: {
				code: newCodeHash,
				numberOfCodeTransfersViaEmail: { increment: 1 },
			},
		});

		await this.mailService.sendMail({
			receiver: verificationInDb.email,
			subject: "User verification - New Code",
			content: `Your new validation code is ${newCode}`,
		});

		return { message: "Verification code resent successfully" };
	}

	async passwordReset({ email }: PasswordResetInput) {
		const user = await this.prisma.user.findUnique({
			where: { email, active: true },
		});

		if (!user) {
			return {
				userVerification: {
					id: crypto.randomUUID(),
					token: generateUserVerificationToken(),
				},
			};
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const codeHash = await hashUserVerificationCode(code);

		const userVerification = await this.prisma.userVerification.create({
			data: {
				email,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.passwordReset,
				userId: user.id,
			},
			select: { id: true, token: true },
		});

		await this.mailService.sendMail({
			receiver: email,
			subject: "Password Reset Code",
			content: `Your password reset code is ${code}`,
		});

		return { userVerification };
	}

	async newPassword(
		{ userVerification, newPassword }: NewPasswordInput,
		metadata: ClientMetadata,
	) {
		const verificationInDb =
			await this.userVerificationService.verifyIfUserVerificationCompleted({
				id: userVerification.id,
				token: userVerification.token,
				goal: UserVerificationGoals.passwordReset,
			});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (!verificationInDb.userId) {
			throw new AppException({
				message: "User ID missing from verification",
				status: HttpStatus.INTERNAL_SERVER_ERROR,
			});
		}

		const hashedPassword = await hashPassword(newPassword);

		const user = await this.prisma.user.update({
			where: { id: verificationInDb.userId },
			data: { password: hashedPassword },
		});

		const { session } = await this.sessionServiceClient.createSession({
			userId: user.id,
			ipAddress: metadata.ipAddress,
			userAgent: metadata.userAgent,
		});

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: { goalAchievedAt: new Date() },
		});

		return { session };
	}

	async logout(userId: string, sessionId: string) {
		await this.sessionServiceClient.disableSession({ userId, sessionId });
		return { message: "Logged out successfully" };
	}
}
