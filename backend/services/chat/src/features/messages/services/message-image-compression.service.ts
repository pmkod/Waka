import { Injectable, Logger } from "@nestjs/common";
import sharp from "sharp";
import { MessageImageCompressionFormat } from "../messages.constants";

@Injectable()
export class MessageImageCompressionService {
	private readonly logger = new Logger(MessageImageCompressionService.name);

	async compressMessageImage(
		buffer: Buffer,
		originalMimeType: string,
		quality: number,
	): Promise<{ buffer: Buffer; mimeType: string }> {
		try {
			const compressed = await sharp(buffer)
				.toFormat(MessageImageCompressionFormat.extension, { quality })
				.toBuffer();

			return {
				buffer: compressed,
				mimeType: MessageImageCompressionFormat.mimeType,
			};
		} catch (error) {
			this.logger.warn(
				`Message image compression fallback to original file: ${String(error)}`,
			);
			return { buffer, mimeType: originalMimeType };
		}
	}
}
