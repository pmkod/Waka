import { Injectable } from "@nestjs/common";
import { StorageService } from "@/core/services/storage.service";

@Injectable()
export class MessageImageStorageService {
	constructor(private readonly storageService: StorageService) {}

	async setMessageImage({
		file,
		fileName,
	}: {
		file: Buffer | Uint8Array | File;
		fileName: string;
	}) {
		await this.storageService.setDiscussionFile({ file, fileName });
	}

	getMessageImage(fileName: string) {
		return this.storageService.getDiscussionFile(fileName);
	}

	async deleteMessageImage(fileName: string) {
		await this.storageService.deleteDiscussionFile(fileName);
	}
}
