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
import { CompleteLoginValidationSchema } from "../authentication.validation-schemas";
import { verifyIfUserVerificationCompleted } from "../user-verification.service";

const completeLoginRouteSpecs = {
	detail: {
		summary: "Complete login",
		tags: [AuthenticationRoutesTag],
	},
	body: CompleteLoginValidationSchema,
} satisfies RouteSpecs;

const completeLoginRoute = new Elysia().post(
	"/user/complete-login",
	async ({ body, headers }) => {
		const { userVerification } = body;

		const verificationInDb = await verifyIfUserVerificationCompleted({
			id: userVerification.id,
			token: userVerification.token,
			goal: UserVerificationGoals.login,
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

		const user = await prisma.user.findUniqueOrThrow({
			where: { id: verificationInDb.userId, active: true },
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
			},
		});

		return { session };
	},
	completeLoginRouteSpecs,
);

export { completeLoginRoute };
