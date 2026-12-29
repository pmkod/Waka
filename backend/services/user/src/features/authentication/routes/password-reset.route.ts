import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import { sendMail } from "@/core/services/mail.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import {
	AuthenticationRoutesTag,
	UserVerificationGoals,
} from "../authentication.constants";
import {
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashUserVerificationCode,
} from "../authentication.functions";
import { PasswordResetValidationSchema } from "../authentication.validation-schemas";

const passwordResetRouteSpecs = {
	detail: {
		summary: "Request password reset",
		tags: [AuthenticationRoutesTag],
	},
	body: PasswordResetValidationSchema,
} satisfies RouteSpecs;

const passwordResetRoute = new Elysia().post(
	"/user/password-reset",
	async ({ body }) => {
		const { email } = body;

		const user = await prisma.user.findUnique({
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

		const userVerification = await prisma.userVerification.create({
			data: {
				email,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.passwordReset,
				userId: user.id,
			},
			select: {
				id: true,
				token: true,
			},
		});

		await sendMail({
			receiver: email,
			subject: "Password Reset Code",
			content: `Your password reset code is ${code}`,
		});

		return { userVerification };
	},
	passwordResetRouteSpecs,
);

export { passwordResetRoute };
