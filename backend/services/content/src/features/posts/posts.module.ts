import { Module } from "@nestjs/common";
import { PostsController } from "./posts.controller";
import { PostsService } from "./posts.service";
import { PostMediaCompressionService } from "./services/post-media-compression.service";
import { PostMediaFilesService } from "./services/post-media-files.service";
import { PostMediaStorageService } from "./services/post-media-storage.service";

@Module({
	controllers: [PostsController],
	providers: [
		PostsService,
		PostMediaCompressionService,
		PostMediaFilesService,
		PostMediaStorageService,
	],
	exports: [PostMediaFilesService],
})
export class PostsModule {}
