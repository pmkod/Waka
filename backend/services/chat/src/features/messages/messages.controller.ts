import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	UploadedFiles,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@/core/auth/auth.guard";
import { CurrentUser } from "@/core/auth/authenticated-user.decorator";
import type { AuthenticatedUser } from "@/core/auth/authenticated-user.type";
import {
	type DiscussionIdParams,
	DiscussionIdParamsSchema,
} from "@/features/discussions/discussions.validation-schemas";
import { MessageImageLimits, MessagesRoutesTag } from "./messages.constants";
import {
	type CreateMessageBody,
	CreateMessageBodySchema,
	type GetMessageImageParams,
	GetMessageImageParamsSchema,
	type GetMessagesQuery,
	GetMessagesQuerySchema,
	type MessageIdParams,
	MessageIdParamsSchema,
	type UpdateMessageInput,
	UpdateMessageSchema,
} from "./messages.validation-schemas";
import { MessagesService } from "./messages.service";

@ApiTags(MessagesRoutesTag)
@Controller("chat")
@UseGuards(AuthGuard)
export class MessagesController {
	constructor(private readonly messagesService: MessagesService) {}

	@Get("get-messages/:discussionId")
	@ApiOperation({ summary: "Get a discussion's messages, newest first" })
	getMessages(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Query({ schema: GetMessagesQuerySchema }) query: GetMessagesQuery,
	) {
		return this.messagesService.getMessages(
			authenticatedUser.id,
			params.discussionId,
			query,
		);
	}

	@Get("get-message-image/:messageId/:imageId/:quality")
	@Header("Cache-Control", "private, no-store")
	@Header("X-Content-Type-Options", "nosniff")
	@ApiOperation({
		summary: "Get a protected message image",
		description:
			"Returns a message image only when the authenticated user is still an active member of its discussion.",
	})
	async getMessageImage(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: GetMessageImageParamsSchema })
		params: GetMessageImageParams,
	) {
		const { streamableFile } = await this.messagesService.getMessageImage(
			authenticatedUser.id,
			params,
		);
		return streamableFile;
	}

	@Post("create-message/:discussionId")
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(
		FilesInterceptor("images", MessageImageLimits.maxCount, {
			limits: { fileSize: MessageImageLimits.maxFileSize },
		}),
	)
	@ApiConsumes("multipart/form-data")
	@ApiOperation({ summary: "Send a message" })
	createMessage(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: DiscussionIdParamsSchema }) params: DiscussionIdParams,
		@Body({ schema: CreateMessageBodySchema }) body: CreateMessageBody,
		@UploadedFiles() files?: Express.Multer.File[],
	) {
		return this.messagesService.createMessage(
			authenticatedUser.id,
			params.discussionId,
			body,
			files,
		);
	}

	@Patch("update-message/:messageId")
	@ApiOperation({ summary: "Edit one of the authenticated user's messages" })
	updateMessage(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: MessageIdParamsSchema }) params: MessageIdParams,
		@Body({ schema: UpdateMessageSchema }) body: UpdateMessageInput,
	) {
		return this.messagesService.updateMessage(
			authenticatedUser.id,
			params.messageId,
			body,
		);
	}

	@Delete("delete-message/:messageId")
	@ApiOperation({ summary: "Delete one of the authenticated user's messages" })
	deleteMessage(
		@CurrentUser() authenticatedUser: AuthenticatedUser,
		@Param({ schema: MessageIdParamsSchema }) params: MessageIdParams,
	) {
		return this.messagesService.deleteMessage(
			authenticatedUser.id,
			params.messageId,
		);
	}
}
