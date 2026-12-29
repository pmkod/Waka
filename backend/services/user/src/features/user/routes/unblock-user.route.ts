import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { UserRoutesTag } from "../user.constants";

const UnblockUserRequestParams = z.object({
	id: z.string(),
});

const unblockUserRouteSpecs = {
	detail: {
		summary: "Unblock a user",
		tags: [UserRoutesTag],
	},
	params: UnblockUserRequestParams,
} satisfies RouteSpecs;

const unblockUserRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/user/unblock-user/:id",
		async ({ authenticatedUser, params }) => {
			const { id: userId } = params;

			const targetUser = await prisma.user.findUnique({
				where: { id: userId },
			});
			if (!targetUser) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			await prisma.block.deleteMany({
				where: { blockerId: authenticatedUser.id, blockedId: userId },
			});

			return { message: "Success" };
		},
		unblockUserRouteSpecs,
	);

export { unblockUserRoute };
