import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { sendMail } from "@/core/services/mail.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import { UserVerificationGoals } from "@/features/authentication/authentication.constants";
import {
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashUserVerificationCode,
} from "@/features/authentication/authentication.functions";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { UserRoutesTag } from "../user.constants";
import { RequestEmailChangeValidationSchema } from "../user.validation-schemas";

const requestEmailChangeRouteSpecs = {
	detail: {
		summary: "Request an email address change",
		tags: [UserRoutesTag],
	},
	body: RequestEmailChangeValidationSchema,
} satisfies RouteSpecs;

const requestEmailChangeRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/user/request-email-change",
		async ({ authenticatedUser, body }) => {
			const newEmail = body.newEmail.toLowerCase();
			const user = await prisma.user.findUnique({
				where: { id: authenticatedUser.id, active: true },
				select: { email: true },
			});

			if (!user) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			if (user.email.toLowerCase() === newEmail) {
				throw new Exception({
					code: ExceptionCodes.email_unchanged,
					message: "This is already your email address",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}

			const existingUser = await prisma.user.findFirst({
				where: { email: newEmail },
				select: { id: true },
			});
			if (existingUser) {
				throw new Exception({
					code: ExceptionCodes.email_already_exists,
					message: "An account with this email address already exists",
					status: HttpStatus.CONFLICT.code,
				});
			}

			const code = generateUserVerificationCode();
			const token = generateUserVerificationToken();
			const codeHash = await hashUserVerificationCode(code);
			const userVerification = await prisma.userVerification.create({
				data: {
					email: newEmail,
					code: codeHash,
					token,
					numberOfFailedAttempts: 0,
					numberOfCodeTransfersViaEmail: 1,
					goal: UserVerificationGoals.emailChange,
					userId: authenticatedUser.id,
				},
				select: { id: true, token: true },
			});

			await sendMail({
				receiver: newEmail,
				subject: "Confirm your new email address",
				content: `Your validation code is ${code}`,
			});

			return { userVerification };
		},
		requestEmailChangeRouteSpecs,
	);

export { requestEmailChangeRoute };
