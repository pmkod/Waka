import { Module } from "@nestjs/common";
import { ReportReasonsController } from "./report-reasons.controller";
import { ReportReasonsService } from "./report-reasons.service";

@Module({
	controllers: [ReportReasonsController],
	providers: [ReportReasonsService],
})
export class ReportReasonsModule {}
