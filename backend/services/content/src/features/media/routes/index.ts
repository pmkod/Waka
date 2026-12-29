import { Elysia } from "elysia";
import { getImageRoute } from "./get-image.route";
import { getVideoRoute } from "./get-video.route";

const mediaRoutes = new Elysia().use(getImageRoute).use(getVideoRoute);

export { getImageRoute, getVideoRoute, mediaRoutes };
