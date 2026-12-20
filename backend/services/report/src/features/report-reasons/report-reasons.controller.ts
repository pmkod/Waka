import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ReportReasonsRoutesTag } from "./report-reasons.constants";
import { ReportReasonsService } from "./report-reasons.service";

@ApiTags(ReportReasonsRoutesTag)
@Controller("report")
export class ReportReasonsController {
	constructor(private readonly reportReasonsService: ReportReasonsService) {}

	@Get("get-report-reasons")
	@ApiOperation({ summary: "Get active report reasons" })
	getReportReasons() {
		return this.reportReasonsService.getActiveReportReasons();
	}
}
