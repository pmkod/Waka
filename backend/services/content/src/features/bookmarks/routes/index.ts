import { Elysia } from "elysia";
import { addBookmarkRoute } from "./add-bookmark.route";
import { createCollectionRoute } from "./create-collection.route";
import { deleteCollectionRoute } from "./delete-collection.route";
import { editCollectionRoute } from "./edit-collection.route";
import { getBookmarksRoute } from "./get-bookmarks.route";
import { getMyCollectionsRoute } from "./get-my-collections.route";
import { removeBookmarkRoute } from "./remove-bookmark.route";

const bookmarksRoutes = new Elysia()
	.use(addBookmarkRoute)
	.use(removeBookmarkRoute)
	.use(getBookmarksRoute)
	.use(createCollectionRoute)
	.use(editCollectionRoute)
	.use(getMyCollectionsRoute)
	.use(deleteCollectionRoute);

export { bookmarksRoutes };
