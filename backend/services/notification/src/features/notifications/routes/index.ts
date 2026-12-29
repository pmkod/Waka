import { Elysia } from "elysia";
import { createNotificationRoute } from "./create-notification.route";
import { getNotificationsRoute } from "./get-notifications.route";
import { markNotificationsSeenRoute } from "./mark-notifications-seen.route";
import { removeNotificationRoute } from "./remove-notification.route";

const notificationsRoutes = new Elysia()
	.use(getNotificationsRoute)
	.use(markNotificationsSeenRoute)
	.use(createNotificationRoute)
	.use(removeNotificationRoute);

export { notificationsRoutes };
