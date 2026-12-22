import { Body, Controller, HttpCode, HttpStatus, Post, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { NodeResponse } from "@nestjs/platform-node";
import { NotificationsRoutesTag } from "./notifications.constants";
import {
	type CreateNotificationInput,
	CreateNotificationSchema,
	type RemoveNotificationInput,
	RemoveNotificationSchema,
} from "./notifications.validation-schemas";
import { NotificationsService } from "./notifications.service";

@ApiTags(NotificationsRoutesTag)
@Controller("internal/notification")
export class InternalNotificationsController {
	constructor(private readonly notificationsService: NotificationsService) {}

	@Post("create-notification")
	@ApiOperation({ summary: "Create a notification from another service" })
	async createNotification(
		@Body({ schema: CreateNotificationSchema }) body: CreateNotificationInput,
		@Res({ passthrough: true }) res: NodeResponse,
	) {
		const result = await this.notificationsService.createNotification(body);
		res.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
		return result;
	}

	@Post("remove-notification")
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: "Remove a notification when its source event is reverted",
	})
	removeNotification(
		@Body({ schema: RemoveNotificationSchema }) body: RemoveNotificationInput,
	) {
		return this.notificationsService.removeNotification(body);
	}
}
