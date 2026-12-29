import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import { getPublicUserProfile } from "../services/get-public-user-profile.service";
import { UserRoutesTag } from "../user.constants";

const GetUserByIdRequestParams = z.object({
	userId: z.string(),
});

const getUserByIdRouteSpecs = {
	detail: {
		summary: "Get user by ID",
		tags: [UserRoutesTag],
	},
	params: GetUserByIdRequestParams,
} satisfies RouteSpecs;

const getUserByIdRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/user/get-user-by-id/:userId",
		async ({ authenticatedUser, params }) => {
			const { userId } = params;

			const user = await getPublicUserProfile(
				{ id: userId },
				authenticatedUser?.id,
			);

			if (!user) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			return user;
		},
		getUserByIdRouteSpecs,
	);

export { getUserByIdRoute };
