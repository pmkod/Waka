export const UserRoutesTag = "User";

export const ProfileMediaMimeTypes = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
] as const;

export const ProfileMediaLimits = {
	profilePictureMaxBytes: 10_000_000,
	coverPictureMaxBytes: 15_000_000,
} as const;
