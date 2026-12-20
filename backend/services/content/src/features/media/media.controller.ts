import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import {
	Controller,
	Get,
	Header,
	Headers,
	HttpStatus,
	Param,
	Req,
	Res,
	StreamableFile,
} from "@nestjs/common";
import {
	ApiOkResponse,
	ApiOperation,
	ApiProduces,
	ApiTags,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppException } from "@/core/exceptions/app.exception";
import { StorageService } from "@/core/services/storage.service";
import { MediaRoutesTag } from "./media.constants";
import { parseVideoRange } from "./video-range";

const FileNameParamsSchema = z.object({
	fileName: z.string().min(1),
});

type FileNameParams = z.infer<typeof FileNameParamsSchema>;

@ApiTags(MediaRoutesTag)
@Controller("content")
export class MediaController {
	constructor(private readonly storageService: StorageService) {}

	@Get("get-image/:fileName")
	@Header("Cache-Control", "public, max-age=31536000, immutable")
	@ApiOperation({ summary: "Serve image file from S3" })
	async getImage(
		@Param({ schema: FileNameParamsSchema }) params: FileNameParams,
	) {
		const { fileName } = params;
		const s3File = this.storageService.getS3File({ fileName });
		const exists = await s3File.exists();
		if (!exists) {
			throw new AppException({
				message: "Image not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const ext = fileName.split(".").pop()?.toLowerCase();
		let mimeType = s3File.type || "image/jpeg";
		if (ext === "webp") mimeType = "image/webp";
		else if (ext === "png") mimeType = "image/png";
		else if (ext === "jpg" || ext === "jpeg") mimeType = "image/jpeg";
		else if (ext === "gif") mimeType = "image/gif";
		else if (ext === "svg") mimeType = "image/svg+xml";

		const nodeStream = Readable.fromWeb(
			s3File.stream() as unknown as WebReadableStream,
		);
		return new StreamableFile(nodeStream, { type: mimeType });
	}

	@Get("get-video/:fileName")
	@ApiProduces("video/mp4", "video/webm", "video/ogg", "video/quicktime")
	@ApiOkResponse({
		description: "Video stream",
		schema: { type: "string", format: "binary" },
	})
	@ApiOperation({
		summary: "Serve video file from S3 with Range streaming support",
	})
	async getVideo(
		@Param({ schema: FileNameParamsSchema }) params: FileNameParams,
		@Headers("range") rangeHeader: string | undefined,
		@Req() req: Request,
		@Res() res: Response,
	) {
		const { fileName } = params;
		const s3File = this.storageService.getS3File({ fileName });
		const exists = await s3File.exists();
		if (!exists) {
			throw new AppException({
				message: "Video not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const ext = fileName.split(".").pop()?.toLowerCase();
		let mimeType = s3File.type || "video/mp4";
		if (ext === "mp4") mimeType = "video/mp4";
		else if (ext === "webm") mimeType = "video/webm";
		else if (ext === "ogg") mimeType = "video/ogg";
		else if (ext === "mov") mimeType = "video/quicktime";

		const fileSize = (await s3File.stat()).size;

		if (rangeHeader) {
			const range = parseVideoRange(rangeHeader, fileSize);
			if (!range) {
				res
					.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
					.setHeader("Content-Range", `bytes */${fileSize}`)
					.send("Requested range not satisfiable");
				return;
			}
			const { start, end } = range;
			const chunkSize = end - start + 1;

			const abortController = new AbortController();
			req.on("close", () => abortController.abort());

			const partial = await fetch(s3File.presign({ expiresIn: 60 }), {
				headers: { Range: `bytes=${start}-${end}` },
				signal: abortController.signal,
			});
			if (partial.status !== HttpStatus.PARTIAL_CONTENT || !partial.body) {
				await partial.body?.cancel();
				throw new AppException({
					message: "Unable to stream the requested video range",
					status: HttpStatus.INTERNAL_SERVER_ERROR,
				});
			}

			res.status(HttpStatus.PARTIAL_CONTENT);
			res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
			res.setHeader("Accept-Ranges", "bytes");
			res.setHeader("Content-Length", chunkSize.toString());
			res.setHeader("Content-Type", mimeType);
			res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
			Readable.fromWeb(partial.body as unknown as WebReadableStream).pipe(res);
			return;
		}

		res.status(HttpStatus.OK);
		res.setHeader("Content-Type", mimeType);
		res.setHeader("Accept-Ranges", "bytes");
		res.setHeader("Content-Length", fileSize.toString());
		res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
		Readable.fromWeb(s3File.stream() as unknown as WebReadableStream).pipe(res);
	}
}
