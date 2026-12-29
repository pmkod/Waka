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
import { isUserVerificationExpired } from "../authentication.functions";
import { CompleteSignupValidationSchema } from "../authentication.validation-schemas";
import { verifyIfUserVerificationCompleted } from "../user-verification.service";

const completeSignupRouteSpecs = {
	detail: {
		summary: "Complete signup",
		tags: [AuthenticationRoutesTag],
	},
	body: CompleteSignupValidationSchema,
} satisfies RouteSpecs;

const completeSignupRoute = new Elysia().post(
	"/user/complete-signup",
	async ({ body, headers }) => {
		const { userVerification, username } = body;

		const verificationInDb = await verifyIfUserVerificationCompleted({
			id: userVerification.id,
			token: userVerification.token,
			goal: UserVerificationGoals.signup,
		});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new Exception({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		if (!verificationInDb.email || !verificationInDb.password) {
			throw new Exception({
				code: ExceptionCodes.invalid_verification_data,
				message: "Invalid verification data",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		const existingUsernameUser = await prisma.user.findFirst({
			where: { username },
		});
		if (existingUsernameUser !== null) {
			throw new Exception({
				code: ExceptionCodes.username_already_exists,
				message: "An account with this username already exists",
				status: HttpStatus.CONFLICT.code,
			});
		}

		const user = await prisma.user.create({
			data: {
				email: verificationInDb.email,
				username,
				fullName: verificationInDb.fullName,
				password: verificationInDb.password,
			},
		});
		const { ipAddress, userAgent } = getRequestClientMetadata(headers);

		const { session } = await sessionServiceClient.createSession({
			userId: user.id,
			ipAddress,
			userAgent,
		});

		await prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: {
				goalAchievedAt: new Date(),
				userId: user.id,
			},
		});

		return { session };
	},
	completeSignupRouteSpecs,
);

export { completeSignupRoute };
