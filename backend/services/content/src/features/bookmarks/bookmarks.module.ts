import { Module } from "@nestjs/common";
import { PostsModule } from "@/features/posts/posts.module";
import { BookmarksController } from "./bookmarks.controller";
import { BookmarksService } from "./bookmarks.service";

@Module({
	imports: [PostsModule],
	controllers: [BookmarksController],
	providers: [BookmarksService],
})
export class BookmarksModule {}
