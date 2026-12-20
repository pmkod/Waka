import { Controller, Get, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import { NotificationsRoutesTag } from "./notifications.constants";
import {
	type GetNotificationsQuery,
	GetNotificationsQuerySchema,
} from "./notifications.validation-schemas";
import { NotificationsService } from "./notifications.service";

@ApiTags(NotificationsRoutesTag)
@Controller("notification")
@UseGuards(AuthGuard)
export class NotificationsController {
	constructor(private readonly notificationsService: NotificationsService) {}

	@Get("get-notifications")
	@ApiOperation({ summary: "Get notifications with cursor pagination" })
	getNotifications(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Query({ schema: GetNotificationsQuerySchema })
		query: GetNotificationsQuery,
	) {
		return this.notificationsService.getNotifications(
			authenticatedUser.id,
			query,
		);
	}

	@Patch("mark-notifications-seen")
	@ApiOperation({ summary: "Mark all notifications as seen" })
	markNotificationsSeen(@CurrentUser() authenticatedUser: AuthenticatedUser) {
		return this.notificationsService.markNotificationsSeen(
			authenticatedUser.id,
		);
	}
}
