import { Injectable, Logger } from "@nestjs/common";
import sharp from "sharp";
import { PostMediaCompressionFormat } from "../posts.constants";

@Injectable()
export class PostMediaCompressionService {
	private readonly logger = new Logger(PostMediaCompressionService.name);

	async compressPostMediaFile({
		buffer,
		mimeType,
		quality,
	}: {
		buffer: Buffer;
		mimeType: string;
		quality: number;
	}): Promise<{ buffer: Buffer; mimeType: string }> {
		if (!mimeType.startsWith("image/")) {
			return { buffer, mimeType };
		}

		try {
			const result = await sharp(buffer)
				.toFormat(PostMediaCompressionFormat.ext, { quality })
				.toBuffer();

			return {
				buffer: result,
				mimeType: PostMediaCompressionFormat.mime,
			};
		} catch (error) {
			this.logger.warn(
				`Image compression fallback to original file: ${String(error)}`,
			);
			return { buffer, mimeType };
		}
	}
}
