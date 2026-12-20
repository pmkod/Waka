import { Module } from "@nestjs/common";
import { DiscussionsModule } from "@/features/discussions/discussions.module";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";
import { MessageImageCompressionService } from "./services/message-image-compression.service";
import { MessageImageStorageService } from "./services/message-image-storage.service";

@Module({
	imports: [DiscussionsModule],
	controllers: [MessagesController],
	providers: [
		MessagesService,
		MessageImageCompressionService,
		MessageImageStorageService,
	],
})
export class MessagesModule {}
