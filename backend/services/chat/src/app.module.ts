import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { EnvSchema } from "./core/config/env.schema";
import { CoreServicesModule } from "./core/core-services.module";
import { GlobalExceptionFilter } from "./core/exceptions/global-exception.filter";
import { HealthController } from "./core/health/health.controller";
import { PrismaModule } from "./core/prisma/prisma.module";
import { DiscussionsModule } from "./features/discussions/discussions.module";
import { MessagesModule } from "./features/messages/messages.module";

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validationSchema: EnvSchema,
		}),
		PrismaModule,
		CoreServicesModule,
		DiscussionsModule,
		MessagesModule,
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
