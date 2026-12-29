import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { UserVerificationGoals } from "@/features/authentication/authentication.constants";
import { isUserVerificationExpired } from "@/features/authentication/authentication.functions";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { verifyIfUserVerificationCompleted } from "@/features/authentication/user-verification.service";
import { UserRoutesTag } from "../user.constants";
import { CompleteEmailChangeValidationSchema } from "../user.validation-schemas";

const changeEmailRouteSpecs = {
	detail: {
		summary: "Change current user email after verification",
		tags: [UserRoutesTag],
	},
	body: CompleteEmailChangeValidationSchema,
} satisfies RouteSpecs;

const changeEmailRoute = new Elysia()
	.use(requireUserAuthentication)
	.put(
		"/user/change-email",
		async ({ authenticatedUser, body }) => {
			const { userVerification } = body;
			const verificationInDb = await verifyIfUserVerificationCompleted({
				id: userVerification.id,
				token: userVerification.token,
				goal: UserVerificationGoals.emailChange,
			});

			if (isUserVerificationExpired(verificationInDb)) {
				throw new Exception({
					code: ExceptionCodes.verification_expired,
					message: "Verification attempt has expired",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}
			if (
				verificationInDb.userId !== authenticatedUser.id ||
				!verificationInDb.email
			) {
				throw new Exception({
					code: ExceptionCodes.invalid_verification_data,
					message: "Invalid verification data",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}
			if (verificationInDb.goalAchievedAt) {
				throw new Exception({
					code: ExceptionCodes.verification_already_used,
					message: "This verification has already been used",
					status: HttpStatus.CONFLICT.code,
				});
			}

			const existingUser = await prisma.user.findFirst({
				where: {
					email: verificationInDb.email,
					NOT: { id: authenticatedUser.id },
				},
				select: { id: true },
			});
			if (existingUser) {
				throw new Exception({
					code: ExceptionCodes.email_already_exists,
					message: "An account with this email address already exists",
					status: HttpStatus.CONFLICT.code,
				});
			}

			const user = await prisma.user.update({
				where: { id: authenticatedUser.id },
				data: {
					email: verificationInDb.email,
				},
				select: { email: true },
			});

			await prisma.userVerification.update({
				where: { id: verificationInDb.id },
				data: { goalAchievedAt: new Date() },
			});

			return { message: "Email updated successfully", email: user.email };
		},
		changeEmailRouteSpecs,
	);

export { changeEmailRoute };
