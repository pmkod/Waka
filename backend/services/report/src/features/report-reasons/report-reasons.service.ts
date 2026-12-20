import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/core/prisma/prisma.service";

@Injectable()
export class ReportReasonsService {
	constructor(private readonly prisma: PrismaService) {}

	async getActiveReportReasons() {
		const reportReasons = await this.prisma.reportReason.findMany({
			where: { active: true },
			orderBy: [{ name: "asc" }, { id: "asc" }],
		});

		return { reportReasons };
	}
}
