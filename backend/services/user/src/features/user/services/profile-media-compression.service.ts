import { Injectable, Logger } from "@nestjs/common";
import sharp from "sharp";

@Injectable()
export class ProfileMediaCompressionService {
	private readonly logger = new Logger(ProfileMediaCompressionService.name);

	async compressProfileMediaFile({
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
				.toFormat("webp", { quality })
				.toBuffer();

			return { buffer: result, mimeType: "image/webp" };
		} catch (error) {
			this.logger.warn(
				`Profile image compression fallback to original file: ${String(error)}`,
			);
			return { buffer, mimeType };
		}
	}
}
