import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { getActiveMembership } from "@/features/discussions/discussions.service";
import { MessagesRoutesTag } from "../messages.constants";
import { MessageIdParams } from "../messages.validation-schemas";

const deleteMessageRouteSpecs = {
	detail: {
		summary: "Delete one of the authenticated user's messages",
		tags: [MessagesRoutesTag],
	},
	params: MessageIdParams,
} satisfies RouteSpecs;

const deleteMessageRoute = new Elysia()
	.use(requireUserAuthentication)
	.delete(
		"/chat/delete-message/:messageId",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { messageId } = params;
			const message = await prisma.message.findUnique({
				where: { id: messageId },
				select: { discussionId: true, senderId: true, deletedAt: true },
			});
			if (!message) {
				throw new Exception({
					code: ExceptionCodes.message_not_found,
					message: "Message not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			await getActiveMembership(message.discussionId, authenticatedUserId);
			if (message.senderId !== authenticatedUserId) {
				throw new Exception({
					code: ExceptionCodes.sender_required_to_delete_message,
					message: "Only the sender can delete this message",
					status: HttpStatus.FORBIDDEN.code,
				});
			}
			if (!message.deletedAt) {
				await prisma.message.update({
					where: { id: messageId },
					data: { content: "", deletedAt: new Date() },
				});
			}

			return {
				message: message.deletedAt
					? "Message already deleted"
					: "Message deleted successfully",
				alreadyDeleted: Boolean(message.deletedAt),
			};
		},
		deleteMessageRouteSpecs,
	);

export { deleteMessageRoute };
