import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { sendMail } from "@/core/services/mail.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import {
	AuthenticationRoutesTag,
	UserVerificationGoals,
} from "../authentication.constants";
import {
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashPassword,
	hashUserVerificationCode,
} from "../authentication.functions";
import { SignupValidationSchema } from "../authentication.validation-schemas";

const signupRouteSpecs = {
	detail: {
		summary: "Signup",
		tags: [AuthenticationRoutesTag],
	},
	body: SignupValidationSchema,
} satisfies RouteSpecs;

const signupRoute = new Elysia().post(
	"/user/signup",
	async ({ body }) => {
		const { email, password, fullName } = body;

		const existingUser = await prisma.user.findFirst({
			where: { email },
		});
		if (existingUser !== null) {
			throw new Exception({
				code: ExceptionCodes.email_already_exists,
				message: "An account with this email address already exists.",
				status: HttpStatus.CONFLICT.code,
			});
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const passwordHash = await hashPassword(password);
		const codeHash = await hashUserVerificationCode(code);

		const userVerification = await prisma.userVerification.create({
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
			select: {
				id: true,
				token: true,
			},
		});

		await sendMail({
			receiver: email,
			subject: "User verification",
			content: `Your validation code is ${code}`,
		});

		return { userVerification };
	},
	signupRouteSpecs,
);

export { signupRoute };
