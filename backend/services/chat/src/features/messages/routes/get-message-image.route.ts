import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { getActiveMembership } from "@/features/discussions/discussions.service";
import { MessagesRoutesTag } from "../messages.constants";
import { getMessageImage } from "../services/message-image-storage.service";

const GetMessageImageRequestParams = z.object({
	messageId: z.string().min(1),
	imageId: z.string().min(1),
	quality: z.enum(["low", "high"]),
});

const getMessageImageRouteSpecs = {
	detail: {
		summary: "Get a protected message image",
		description:
			"Returns a message image only when the authenticated user is still an active member of its discussion.",
		tags: [MessagesRoutesTag],
	},
	params: GetMessageImageRequestParams,
} satisfies RouteSpecs;

const getMessageImageRoute = new Elysia()
	.use(requireUserAuthentication)
	.get(
		"/chat/get-message-image/:messageId/:imageId/:quality",
		async ({ authenticatedUser, params }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { messageId, imageId, quality } = params;
			const image = await prisma.messageMedia.findFirst({
				where: {
					id: imageId,
					messageId,
					type: "IMAGE",
					message: { deletedAt: null },
				},
				select: {
					mimeType: true,
					lowQualityFileName: true,
					highQualityFileName: true,
					message: { select: { discussionId: true } },
				},
			});

			if (!image) {
				throw new Exception({
					message: "Message image not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			await getActiveMembership(
				image.message.discussionId,
				authenticatedUserId,
			);

			const fileName =
				quality === "low"
					? image.lowQualityFileName
					: image.highQualityFileName;
			if (!fileName) {
				throw new Exception({
					message: "Requested message image quality not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const s3File = getMessageImage(fileName);
			if (!(await s3File.exists())) {
				throw new Exception({
					message: "Message image file not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const extension = fileName.split(".").pop()?.toLowerCase();
			const mimeType =
				quality === "low" && extension === "webp"
					? "image/webp"
					: image.mimeType || s3File.type || "application/octet-stream";

			return new Response(s3File.stream(), {
				status: HttpStatus.OK.code,
				headers: {
					"Content-Type": mimeType,
					"Cache-Control": "private, no-store",
					"X-Content-Type-Options": "nosniff",
				},
			});
		},
		getMessageImageRouteSpecs,
	);

export { getMessageImageRoute };
