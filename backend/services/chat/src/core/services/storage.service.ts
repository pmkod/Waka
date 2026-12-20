import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { S3Client } from "bun";
import type { EnvConfig } from "@/core/config/env.schema";

@Injectable()
export class StorageService {
	private readonly s3Client: S3Client;
	private readonly bucket: string;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.bucket = configService.get("S3_DISCUSSION_BUCKET", { infer: true });
		this.s3Client = new S3Client({
			accessKeyId: configService.get("S3_ACCESS_KEY_ID", { infer: true }),
			secretAccessKey: configService.get("S3_SECRET_ACCESS_KEY", {
				infer: true,
			}),
			bucket: this.bucket,
			endpoint: configService.get("S3_ENDPOINT", { infer: true }),
		});
	}

	async setDiscussionFile({
		file,
		fileName,
	}: {
		file: File | Blob | ArrayBuffer | Uint8Array;
		fileName: string;
	}) {
		await this.s3Client.write(fileName, file, {
			bucket: this.bucket,
		});
	}

	getDiscussionFile(fileName: string) {
		return this.s3Client.file(fileName, { bucket: this.bucket });
	}

	async deleteDiscussionFile(fileName: string) {
		await this.s3Client.delete(fileName, {
			bucket: this.bucket,
		});
	}
}
