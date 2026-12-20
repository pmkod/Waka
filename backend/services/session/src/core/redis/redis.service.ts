import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient } from "redis";
import type { EnvConfig } from "@/core/config/env.schema";

@Injectable()
export class RedisService implements OnModuleDestroy {
	private readonly logger = new Logger(RedisService.name);
	private readonly client;
	private connectionPromise?: Promise<unknown>;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.client = createClient({
			url: configService.get("REDIS_URL", { infer: true }),
		});

		this.client.on("error", (error) => {
			this.logger.error("[SESSION SERVICE REDIS ERROR]", error);
		});
	}

	async getClient() {
		if (!this.client.isOpen) {
			this.connectionPromise ??= this.client.connect().finally(() => {
				this.connectionPromise = undefined;
			});
			await this.connectionPromise;
		}

		return this.client;
	}

	async ping() {
		const client = await this.getClient();
		return client.ping();
	}

	async onModuleDestroy() {
		if (this.client.isOpen) {
			await this.client.quit();
		}
	}
}
