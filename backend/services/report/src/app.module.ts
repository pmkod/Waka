import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { EnvSchema } from "./core/config/env.schema";
import { GlobalExceptionFilter } from "./core/exceptions/global-exception.filter";
import { HealthController } from "./core/health/health.controller";
import { PrismaModule } from "./core/prisma/prisma.module";
import { ReportReasonsModule } from "./features/report-reasons/report-reasons.module";
import { ReportsModule } from "./features/reports/reports.module";

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validationSchema: EnvSchema,
		}),
		PrismaModule,
		ReportReasonsModule,
		ReportsModule,
	],
	controllers: [HealthController],
	providers: [
		{
			provide: APP_PIPE,
			useFactory: () =>
				new StandardSchemaValidationPipe({
					transform: true,
				}),
		},
		{
			provide: APP_FILTER,
			useClass: GlobalExceptionFilter,
		},
	],
})
export class AppModule {}
