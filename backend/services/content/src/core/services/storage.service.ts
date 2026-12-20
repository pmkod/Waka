import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { S3Client } from "bun";
import type { EnvConfig } from "@/core/config/env.schema";

@Injectable()
export class StorageService {
	private readonly s3Client: S3Client;
	private readonly defaultBucket: string;
	private readonly endpoint: string;
	private readonly publicUrl?: string;

	constructor(configService: ConfigService<EnvConfig, true>) {
		this.defaultBucket = configService.get("S3_BUCKET", { infer: true });
		this.endpoint = configService.get("S3_ENDPOINT", { infer: true });
		this.publicUrl = configService.get("S3_PUBLIC_URL", { infer: true });
		this.s3Client = new S3Client({
			accessKeyId: configService.get("S3_ACCESS_KEY_ID", { infer: true }),
			secretAccessKey: configService.get("S3_SECRET_ACCESS_KEY", {
				infer: true,
			}),
			bucket: this.defaultBucket,
			endpoint: this.endpoint,
		});
	}

	async setFile({
		file,
		filename,
		bucket,
	}: {
		file: File | Blob | ArrayBuffer | Uint8Array;
		filename: string;
		bucket?: string;
	}): Promise<string> {
		const targetBucket = bucket || this.defaultBucket;
		await this.s3Client.write(filename, file, { bucket: targetBucket });
		const baseUrl = this.publicUrl || `${this.endpoint}/${targetBucket}`;
		return `${baseUrl}/${filename}`;
	}

	getS3File({ fileName, bucket }: { fileName: string; bucket?: string }) {
		const targetBucket = bucket || this.defaultBucket;
		return this.s3Client.file(fileName, { bucket: targetBucket });
	}

	async getFile({ fileName, bucket }: { fileName: string; bucket?: string }) {
		const file = this.getS3File({ fileName, bucket });
		return await file.arrayBuffer();
	}

	async deleteFile({
		fileName,
		bucket,
	}: {
		fileName: string;
		bucket?: string;
	}) {
		const targetBucket = bucket || this.defaultBucket;
		await this.s3Client.delete(fileName, { bucket: targetBucket });
	}
}
