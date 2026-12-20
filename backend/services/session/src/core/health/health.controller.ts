import { Controller, Get } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { RedisService } from "@/core/redis/redis.service";

@ApiExcludeController()
@Controller("health")
export class HealthController {
	constructor(private readonly redisService: RedisService) {}

	@Get()
	async check() {
		await this.redisService.ping();
		return { status: "ok" };
	}
}
