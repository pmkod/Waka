import { Elysia } from "elysia";
import { getReportReasonsRoute } from "./get-report-reasons.route";

const reportReasonsRoutes = new Elysia().use(getReportReasonsRoute);

export { reportReasonsRoutes };
