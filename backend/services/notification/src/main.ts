import "reflect-metadata";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import {
	NodeAdapter,
	type NestNodeApplication,
	type NodeRequest,
	type NodeResponse,
} from "@nestjs/platform-node";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { apiReference } from "@scalar/nestjs-api-reference";
import { AppModule } from "./app.module";
import type { EnvConfig } from "./core/config/env.schema";
import { Environments } from "./core/constants/environment.constants";
import { enrichOpenApiDocumentWithResponses } from "./core/openapi/enrich-openapi-responses";

async function bootstrap() {
	const app = await NestFactory.create<NestNodeApplication>(
		AppModule,
		new NodeAdapter(),
	);
	app.enableShutdownHooks();

	const configService = app.get(ConfigService<EnvConfig, true>);
	const nodeEnv = configService.get("NODE_ENV", { infer: true });
	const port = configService.get("PORT", { infer: true });

	if (nodeEnv === Environments.development) {
		const swaggerConfig = new DocumentBuilder()
			.setTitle("Social Media Notification Service API")
			.setVersion("1.0.0")
			.build();
		const baseDocument = SwaggerModule.createDocument(app, swaggerConfig);
		let enrichedDocument: ReturnType<typeof SwaggerModule.createDocument> | null =
			null;

		app.getHttpAdapter().get("/openapi", (_req: NodeRequest, res: NodeResponse) => {
			enrichedDocument ??= enrichOpenApiDocumentWithResponses(baseDocument);
			res.json(enrichedDocument);
		});
		app.use("/scalar", apiReference({ url: "/openapi" }));
	}

	await app.listen(port);
}

bootstrap();
