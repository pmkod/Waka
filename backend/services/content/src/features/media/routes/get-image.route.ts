import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { getS3File } from "@/core/services/storage.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import { MediaRoutesTag } from "../media.constants";

const GetImageRequestParams = z.object({
	fileName: z.string(),
});

const getImageRouteSpecs = {
	detail: {
		summary: "Serve image file from S3",
		tags: [MediaRoutesTag],
	},
	params: GetImageRequestParams,
} satisfies RouteSpecs;

const getImageRoute = new Elysia().get(
	"/content/get-image/:fileName",
	async ({ params }) => {
		const { fileName } = params;

		const s3File = getS3File({ fileName });
		const exists = await s3File.exists();
		if (!exists) {
			throw new Exception({
				message: "Image not found",
				status: HttpStatus.NOT_FOUND.code,
			});
		}

		const ext = fileName.split(".").pop()?.toLowerCase();
		let mimeType = s3File.type || "image/jpeg";
		if (ext === "webp") mimeType = "image/webp";
		else if (ext === "png") mimeType = "image/png";
		else if (ext === "jpg" || ext === "jpeg") mimeType = "image/jpeg";
		else if (ext === "gif") mimeType = "image/gif";
		else if (ext === "svg") mimeType = "image/svg+xml";

		return new Response(s3File.stream(), {
			status: HttpStatus.OK.code,
			headers: {
				"Content-Type": mimeType,
				"Cache-Control": "public, max-age=31536000, immutable",
			},
		});
	},
	getImageRouteSpecs,
);

export { getImageRoute };
