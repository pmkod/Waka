import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { getRequestClientMetadata } from "@/core/functions/request.functions";
import { sessionServiceClient } from "@/core/service-clients/session-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import {
	AuthenticationRoutesTag,
	UserVerificationGoals,
} from "../authentication.constants";
import {
	hashPassword,
	isUserVerificationExpired,
} from "../authentication.functions";
import { NewPasswordValidationSchema } from "../authentication.validation-schemas";
import { verifyIfUserVerificationCompleted } from "../user-verification.service";

const newPasswordRouteSpecs = {
	detail: {
		summary: "Set new password after verification",
		tags: [AuthenticationRoutesTag],
	},
	body: NewPasswordValidationSchema,
} satisfies RouteSpecs;

const newPasswordRoute = new Elysia().post(
	"/user/new-password",
	async ({ body, headers }) => {
		const { userVerification, newPassword } = body;

		const verificationInDb = await verifyIfUserVerificationCompleted({
			id: userVerification.id,
			token: userVerification.token,
			goal: UserVerificationGoals.passwordReset,
		});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new Exception({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		if (!verificationInDb.userId) {
			throw new Exception({
				message: "User ID missing from verification",
				status: HttpStatus.INTERNAL_SERVER_ERROR.code,
			});
		}

		const hashedPassword = await hashPassword(newPassword);

		const user = await prisma.user.update({
			where: { id: verificationInDb.userId },
			data: { password: hashedPassword },
		});

		const { ipAddress, userAgent } = getRequestClientMetadata(headers);

		const { session } = await sessionServiceClient.createSession({
			userId: user.id,
			ipAddress,
			userAgent,
		});

		await prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: { goalAchievedAt: new Date() },
		});

		return { session };
	},
	newPasswordRouteSpecs,
);

export { newPasswordRoute };
