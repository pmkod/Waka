import { Elysia } from "elysia";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { ReportReasonsRoutesTag } from "../report-reasons.constants";

const getReportReasonsRouteSpecs = {
	detail: {
		summary: "Get active report reasons",
		tags: [ReportReasonsRoutesTag],
	},
} satisfies RouteSpecs;

const getReportReasonsRoute = new Elysia().get(
	"/report/get-report-reasons",
	async () => {
		const reportReasons = await prisma.reportReason.findMany({
			where: { active: true },
			orderBy: [{ name: "asc" }, { id: "asc" }],
		});

		return { reportReasons };
	},
	getReportReasonsRouteSpecs,
);

export { getReportReasonsRoute };
