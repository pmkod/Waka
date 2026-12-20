import { z } from "zod";
import {
	MessageImageLimits,
	MessageImageMimeTypes,
} from "./messages.constants";

export const CreateMessageBodySchema = z.object({
	content: z.string().trim().max(4000).optional().default(""),
	parentMessageId: z.string().min(1).optional(),
});

export const UploadedMessageImageSchema = z.object({
	originalname: z.string(),
	mimetype: z.enum(MessageImageMimeTypes),
	size: z.number().int().min(1).max(MessageImageLimits.maxFileSize),
	buffer: z.instanceof(Buffer),
});

export const UploadedMessageImagesSchema = z
	.array(UploadedMessageImageSchema)
	.max(MessageImageLimits.maxCount);

export const UpdateMessageSchema = z.object({
	content: z.string().trim().min(1).max(4000),
});

export const MessageIdParamsSchema = z.object({
	messageId: z.string().min(1),
});

export const GetMessagesQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(30),
	cursorCreatedAt: z.iso.datetime().optional(),
	cursorId: z.string().min(1).optional(),
});

export const GetMessageImageParamsSchema = z.object({
	messageId: z.string().min(1),
	imageId: z.string().min(1),
	quality: z.enum(["low", "high"]),
});

export type CreateMessageBody = z.infer<typeof CreateMessageBodySchema>;
export type UploadedMessageImage = z.infer<typeof UploadedMessageImageSchema>;
export type UploadedMessageImages = z.infer<typeof UploadedMessageImagesSchema>;
export type UpdateMessageInput = z.infer<typeof UpdateMessageSchema>;
export type MessageIdParams = z.infer<typeof MessageIdParamsSchema>;
export type GetMessagesQuery = z.infer<typeof GetMessagesQuerySchema>;
export type GetMessageImageParams = z.infer<typeof GetMessageImageParamsSchema>;
