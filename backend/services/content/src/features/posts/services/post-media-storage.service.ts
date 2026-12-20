import { Injectable } from "@nestjs/common";
import { StorageService } from "@/core/services/storage.service";

@Injectable()
export class PostMediaStorageService {
	constructor(private readonly storageService: StorageService) {}

	async getPostMediaFile({ fileName }: { fileName: string }) {
		return this.storageService.getFile({ fileName });
	}

	async setPostMediaFile({
		file,
		filename,
	}: {
		file: Buffer | Uint8Array | File;
		filename: string;
	}) {
		await this.storageService.setFile({ file, filename });
	}

	async deletePostMediaFile({ fileName }: { fileName: string }) {
		await this.storageService.deleteFile({ fileName });
	}
}
