import { Module } from "@nestjs/common";
import { InternalSessionsController } from "./internal-sessions.controller";
import { SessionsController } from "./sessions.controller";
import { SessionsService } from "./sessions.service";

@Module({
	controllers: [SessionsController, InternalSessionsController],
	providers: [SessionsService],
})
export class SessionsModule {}
