export const PostsRoutesTag = "Posts";

export const PostMediaTypes = {
	IMAGE: "IMAGE",
	VIDEO: "VIDEO",
} as const;

export const PostMediaCompressionFormat = {
	ext: "webp",
	mime: "image/webp",
} as const;

export const PostMediaLimits = {
	maxCount: 4,
	maxFileSize: 20_000_000,
} as const;

export const PostMediaMimeTypes = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"video/mp4",
	"video/webm",
	"video/ogg",
] as const;
