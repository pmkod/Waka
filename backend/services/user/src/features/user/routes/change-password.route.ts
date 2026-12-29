import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import {
	comparePasswordToHash,
	hashPassword,
} from "@/features/authentication/authentication.functions";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { UserRoutesTag } from "../user.constants";
import { ChangePasswordValidationSchema } from "../user.validation-schemas";

const changePasswordRouteSpecs = {
	detail: {
		summary: "Change current user password",
		tags: [UserRoutesTag],
	},
	body: ChangePasswordValidationSchema,
} satisfies RouteSpecs;

const changePasswordRoute = new Elysia()
	.use(requireUserAuthentication)
	.put(
		"/user/change-password",
		async ({ authenticatedUser, body }) => {
			const { currentPassword, newPassword } = body;
			const user = await prisma.user.findUnique({
				where: { id: authenticatedUser.id, active: true },
				select: { password: true },
			});

			if (!user) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const isCurrentPasswordValid = await comparePasswordToHash({
				password: currentPassword,
				hash: user.password,
			});
			if (!isCurrentPasswordValid) {
				throw new Exception({
					code: ExceptionCodes.current_password_incorrect,
					message: "Current password is incorrect",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}

			const passwordHash = await hashPassword(newPassword);
			await prisma.user.update({
				where: { id: authenticatedUser.id },
				data: { password: passwordHash },
			});

			return { message: "Password updated successfully" };
		},
		changePasswordRouteSpecs,
	);

export { changePasswordRoute };
