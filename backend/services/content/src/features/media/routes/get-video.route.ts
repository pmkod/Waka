import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { Exception } from "@/core/exceptions/exception";
import { getS3File } from "@/core/services/storage.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import { MediaRoutesTag } from "../media.constants";
import { parseVideoRange } from "../video-range";

const GetVideoRequestParams = z.object({
	fileName: z.string(),
});

const getVideoRouteSpecs = {
	detail: {
		summary: "Serve video file from S3 with Range streaming support",
		tags: [MediaRoutesTag],
	},
	params: GetVideoRequestParams,
} satisfies RouteSpecs;

const getVideoRoute = new Elysia().get(
	"/content/get-video/:fileName",
	async ({ params, headers, request }) => {
		const { fileName } = params;

		const s3File = getS3File({ fileName });
		const exists = await s3File.exists();
		if (!exists) {
			throw new Exception({
				message: "Video not found",
				status: HttpStatus.NOT_FOUND.code,
			});
		}

		const ext = fileName.split(".").pop()?.toLowerCase();
		let mimeType = s3File.type || "video/mp4";
		if (ext === "mp4") mimeType = "video/mp4";
		else if (ext === "webm") mimeType = "video/webm";
		else if (ext === "ogg") mimeType = "video/ogg";
		else if (ext === "mov") mimeType = "video/quicktime";

		const fileSize = (await s3File.stat()).size;
		const rangeHeader = headers.range;

		if (rangeHeader) {
			const range = parseVideoRange(rangeHeader, fileSize);
			if (!range) {
				return new Response("Requested range not satisfiable", {
					status: HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE.code,
					headers: {
						"Content-Range": `bytes */${fileSize}`,
					},
				});
			}
			const { start, end } = range;

			const chunkSize = end - start + 1;
			// Bun 1.2's S3 slice().stream() ignores the slice. Request the range
			// explicitly and relay the stream, without buffering the whole video.
			const partial = await fetch(s3File.presign({ expiresIn: 60 }), {
				headers: { Range: `bytes=${start}-${end}` },
				signal: request.signal,
			});
			if (partial.status !== HttpStatus.PARTIAL_CONTENT.code || !partial.body) {
				await partial.body?.cancel();
				throw new Exception({
					message: "Unable to stream the requested video range",
					status: HttpStatus.INTERNAL_SERVER_ERROR.code,
				});
			}

			return new Response(partial.body, {
				status: HttpStatus.PARTIAL_CONTENT.code,
				headers: {
					"Content-Range": `bytes ${start}-${end}/${fileSize}`,
					"Accept-Ranges": "bytes",
					"Content-Length": chunkSize.toString(),
					"Content-Type": mimeType,
					"Cache-Control": "public, max-age=31536000, immutable",
				},
			});
		}

		return new Response(s3File.stream(), {
			status: HttpStatus.OK.code,
			headers: {
				"Content-Type": mimeType,
				"Accept-Ranges": "bytes",
				"Content-Length": fileSize.toString(),
				"Cache-Control": "public, max-age=31536000, immutable",
			},
		});
	},
	getVideoRouteSpecs,
);

export { getVideoRoute };
