import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { UserRoutesTag } from "../user.constants";

const getMeRouteSpecs = {
	detail: {
		summary: "Get current authenticated user profile",
		tags: [UserRoutesTag],
	},
} satisfies RouteSpecs;

const getMeRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/user/get-me",
		async ({ authenticatedUser }) => {
			const user = await prisma.user.findUnique({
				where: { id: authenticatedUser.id },
				select: {
					id: true,
					email: true,
					username: true,
					fullName: true,
					unseenNotificationsCount: true,
					createdAt: true,
					lowQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
				},
			});

			if (!user) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			return { user };
		},
		getMeRouteSpecs,
	);

export { getMeRoute };
