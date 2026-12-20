export const MessagesRoutesTag = "Messages";

export const MessageImageCompressionFormat = {
	extension: "webp",
	mimeType: "image/webp",
} as const;

export const MessageImageLimits = {
	maxCount: 4,
	maxFileSize: 20_000_000,
} as const;

export const MessageImageMimeTypes = [
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;
