import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { EnvSchema } from "./core/config/env.schema";
import { CoreServicesModule } from "./core/core-services.module";
import { GlobalExceptionFilter } from "./core/exceptions/global-exception.filter";
import { HealthController } from "./core/health/health.controller";
import { PrismaModule } from "./core/prisma/prisma.module";
import { BookmarksModule } from "./features/bookmarks/bookmarks.module";
import { CommentsModule } from "./features/comments/comments.module";
import { MediaModule } from "./features/media/media.module";
import { PostsModule } from "./features/posts/posts.module";

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validationSchema: EnvSchema,
		}),
		PrismaModule,
		CoreServicesModule,
		PostsModule,
		CommentsModule,
		BookmarksModule,
		MediaModule,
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
