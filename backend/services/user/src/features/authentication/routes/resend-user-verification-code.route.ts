import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { sendMail } from "@/core/services/mail.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import {
	AuthenticationRoutesTag,
	MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL,
} from "../authentication.constants";
import {
	generateUserVerificationCode,
	hashUserVerificationCode,
	isUserVerificationExpired,
} from "../authentication.functions";
import { ResendUserVerificationCodeValidationSchema } from "../authentication.validation-schemas";

const resendUserVerificationCodeRouteSpecs = {
	detail: {
		summary: "Resend verification code",
		tags: [AuthenticationRoutesTag],
	},
	body: ResendUserVerificationCodeValidationSchema,
} satisfies RouteSpecs;

const resendUserVerificationCodeRoute = new Elysia().post(
	"/user/resend-user-verification-code",
	async ({ body }) => {
		const { userVerification } = body;

		const verificationInDb = await prisma.userVerification.findFirst({
			where: {
				id: userVerification.id,
				token: userVerification.token,
				disabledAt: null,
			},
		});

		if (!verificationInDb || !verificationInDb.email) {
			throw new Exception({
				code: ExceptionCodes.verification_not_found_or_expired,
				message: "Verification attempt not found or expired",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		if (isUserVerificationExpired(verificationInDb)) {
			throw new Exception({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		if (
			verificationInDb.numberOfCodeTransfersViaEmail >=
			MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL
		) {
			throw new Exception({
				code: ExceptionCodes.verification_code_resends_limit_reached,
				message: `Vous avez atteint le nombre maximal de renvois de code (${MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL}).`,
				status: HttpStatus.TOO_MANY_REQUESTS.code,
			});
		}

		const newCode = generateUserVerificationCode();
		const newCodeHash = await hashUserVerificationCode(newCode);

		await prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: {
				code: newCodeHash,
				numberOfCodeTransfersViaEmail: { increment: 1 },
			},
		});

		await sendMail({
			receiver: verificationInDb.email,
			subject: "User verification - New Code",
			content: `Your new validation code is ${newCode}`,
		});

		return { message: "Verification code resent successfully" };
	},
	resendUserVerificationCodeRouteSpecs,
);

export { resendUserVerificationCodeRoute };
