import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/core/prisma/prisma.service";
import type { CreateReportInput } from "./reports.validation-schemas";

@Injectable()
export class ReportsService {
	constructor(private readonly prisma: PrismaService) {}

	async createReport(reporterId: string, body: CreateReportInput) {
		await this.prisma.report.create({
			data: {
				reporterId,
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

		return { message: "Report submitted successfully" };
	}
}
