import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import { getPublicUserProfile } from "../services/get-public-user-profile.service";
import { UserRoutesTag } from "../user.constants";

const GetUserByUsernameRequestParams = z.object({
	username: z.string().min(1),
});

const getUserByUsernameRouteSpecs = {
	detail: {
		summary: "Get a public user profile by username",
		tags: [UserRoutesTag],
	},
	params: GetUserByUsernameRequestParams,
} satisfies RouteSpecs;

const getUserByUsernameRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/user/get-user-by-username/:username",
		async ({ authenticatedUser, params }) => {
			const { username } = params;
			const user = await getPublicUserProfile(
				{ username },
				authenticatedUser?.id,
			);

			if (!user) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			return { user };
		},
		getUserByUsernameRouteSpecs,
	);

export { getUserByUsernameRoute };
