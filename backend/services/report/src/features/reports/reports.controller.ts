import {
	Body,
	Controller,
	HttpCode,
	HttpStatus,
	Post,
	UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { ReportsRoutesTag } from "./reports.constants";
import { type CreateReportInput, CreateReportSchema } from "./reports.validation-schemas";
import { ReportsService } from "./reports.service";

@ApiTags(ReportsRoutesTag)
@Controller("report")
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Post("create-report")
	@UseGuards(AuthGuard)
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({ summary: "Report a post, comment, user, or discussion" })
	createReport(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Body({ schema: CreateReportSchema }) body: CreateReportInput,
	) {
		return this.reportsService.createReport(authenticatedUser.id, body);
	}
}
