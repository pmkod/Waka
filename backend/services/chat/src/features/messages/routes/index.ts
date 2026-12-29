import { Elysia } from "elysia";
import { createMessageRoute } from "./create-message.route";
import { deleteMessageRoute } from "./delete-message.route";
import { getMessageImageRoute } from "./get-message-image.route";
import { getMessagesRoute } from "./get-messages.route";
import { updateMessageRoute } from "./update-message.route";

const messagesRoutes = new Elysia()
	.use(getMessagesRoute)
	.use(getMessageImageRoute)
	.use(createMessageRoute)
	.use(updateMessageRoute)
	.use(deleteMessageRoute);

export { messagesRoutes };
