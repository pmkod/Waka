import "reflect-metadata";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { apiReference } from "@scalar/nestjs-api-reference";
import type { Request, Response } from "express";
import { AppModule } from "./app.module";
import type { EnvConfig } from "./core/config/env.schema";
import { Environments } from "./core/constants/environment.constants";

async function bootstrap() {
	const app = await NestFactory.create(AppModule);
	app.enableShutdownHooks();

	const configService = app.get(ConfigService<EnvConfig, true>);
	const nodeEnv = configService.get("NODE_ENV", { infer: true });
	const port = configService.get("PORT", { infer: true });

	if (nodeEnv === Environments.development) {
		const swaggerConfig = new DocumentBuilder()
			.setTitle("Social Media Notification Service API")
			.setVersion("1.0.0")
			.build();
		const document = SwaggerModule.createDocument(app, swaggerConfig);

		app.getHttpAdapter().get("/openapi", (_req: Request, res: Response) => {
			res.json(document);
		});
		app.use("/scalar", apiReference({ url: "/openapi" }));
	}

	await app.listen(port);
}

bootstrap();
