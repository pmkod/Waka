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
	comparePasswordToHash,
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashUserVerificationCode,
} from "../authentication.functions";
import { LoginValidationSchema } from "../authentication.validation-schemas";

const loginRouteSpecs = {
	detail: {
		summary: "Login",
		tags: [AuthenticationRoutesTag],
	},
	body: LoginValidationSchema,
} satisfies RouteSpecs;

const loginRoute = new Elysia().post(
	"/user/login",
	async ({ body }) => {
		const { emailOrUsername, password } = body;

		const user = await prisma.user.findFirst({
			where: {
				OR: [{ email: emailOrUsername }, { username: emailOrUsername }],
				active: true,
			},
		});

		if (!user) {
			throw new Exception({
				code: ExceptionCodes.incorrect_email_or_password,
				message: "Invalid email/username or password. Please try again",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		const isPasswordValid = await comparePasswordToHash({
			password,
			hash: user.password,
		});

		if (!isPasswordValid) {
			throw new Exception({
				code: ExceptionCodes.incorrect_email_or_password,
				message: "Invalid email/username or password. Please try again",
				status: HttpStatus.BAD_REQUEST.code,
			});
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const codeHash = await hashUserVerificationCode(code);

		const userVerification = await prisma.userVerification.create({
			data: {
				email: user.email,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.login,
				userId: user.id,
			},
			select: {
				id: true,
				token: true,
			},
		});

		await sendMail({
			receiver: user.email,
			subject: "User verification",
			content: `Your validation code is ${code}`,
		});

		return { userVerification };
	},
	loginRouteSpecs,
);

export { loginRoute };
