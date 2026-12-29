import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { ReportsRoutesTag } from "../reports.constants";
import { CreateReportSchema } from "../reports.validation-schemas";

const createReportRouteSpecs = {
	detail: {
		summary: "Report a post, comment, user, or discussion",
		tags: [ReportsRoutesTag],
	},
	body: CreateReportSchema,
} satisfies RouteSpecs;

const createReportRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/report/create-report",
		async ({ authenticatedUser, body, set }) => {
			await prisma.report.create({
				data: {
					reporterId: authenticatedUser.id,
					reasonId: body.reasonId,
					postId: body.postId,
					commentId: body.commentId,
					userId: body.userId,
					discussionId: body.discussionId,
					reasonText: body.reasonText,
					description: body.description,
				},
				include: { reason: true },
			});

			set.status = HttpStatus.CREATED.code;
			return { message: "Report submitted successfully" };
		},
		createReportRouteSpecs,
	);

export { createReportRoute };
