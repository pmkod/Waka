import { z } from "zod";
import { NotificationEventTypesValues } from "./notifications.constants";

export const NotificationEventTypeSchema = z.enum(NotificationEventTypesValues);

export const CreateNotificationSchema = z.object({
	recipientId: z.string().min(1),
	initiatorId: z.string().min(1),
	eventType: NotificationEventTypeSchema,
	targetId: z.string().min(1).optional(),
	groupKey: z.string().min(1),
});

export const RemoveNotificationSchema = z.object({
	eventType: NotificationEventTypeSchema,
	recipientId: z.string().min(1),
	initiatorId: z.string().min(1),
	targetId: z.string().min(1).optional(),
	groupKey: z.string().min(1),
});

export const GetNotificationsQuerySchema = z
	.object({
		limit: z.coerce.number().int().min(1).max(50).optional().default(25),
		cursorCreatedAt: z.iso.datetime().optional(),
		cursorId: z.string().min(1).optional(),
	})
	.refine(
		(query) => Boolean(query.cursorCreatedAt) === Boolean(query.cursorId),
		{ message: "cursorCreatedAt and cursorId must be provided together" },
	);

export type NotificationEventTypeInput = z.infer<
	typeof NotificationEventTypeSchema
>;
export type CreateNotificationInput = z.infer<typeof CreateNotificationSchema>;
export type RemoveNotificationInput = z.infer<typeof RemoveNotificationSchema>;
export type GetNotificationsQuery = z.infer<typeof GetNotificationsQuerySchema>;
