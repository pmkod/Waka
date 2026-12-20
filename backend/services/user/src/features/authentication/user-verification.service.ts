import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";

@Injectable()
export class UserVerificationService {
	constructor(private readonly prisma: PrismaService) {}

	async verifyIfUserVerificationCompleted({
		id,
		token,
		goal,
	}: {
		id: string;
		token: string;
		goal: string;
	}) {
		const userVerification = await this.prisma.userVerification.findFirst({
			where: {
				id,
				token,
				goal,
				disabledAt: null,
			},
		});

		if (!userVerification) {
			throw new AppException({
				code: ExceptionCodes.verification_not_found_or_expired,
				message: "Verification process invalid or expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		if (!userVerification.verifiedAt) {
			throw new AppException({
				code: ExceptionCodes.verification_not_completed,
				message: "User verification code has not been validated yet",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		return userVerification;
	}
}
