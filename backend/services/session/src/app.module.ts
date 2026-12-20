import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { EnvSchema } from "./core/config/env.schema";
import { GlobalExceptionFilter } from "./core/exceptions/global-exception.filter";
import { HealthController } from "./core/health/health.controller";
import { RedisModule } from "./core/redis/redis.module";
import { SessionsModule } from "./features/sessions/sessions.module";

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validationSchema: EnvSchema,
		}),
		RedisModule,
		SessionsModule,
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
