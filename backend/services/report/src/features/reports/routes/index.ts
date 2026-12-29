import { Elysia } from "elysia";
import { createReportRoute } from "./create-report.route";

const reportsRoutes = new Elysia().use(createReportRoute);

export { reportsRoutes };
