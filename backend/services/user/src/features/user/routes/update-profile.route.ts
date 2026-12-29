import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { deleteFile, setFile } from "@/core/services/storage.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { compressProfileMediaFile } from "../services/profile-media-compression.service";
import { UserRoutesTag } from "../user.constants";
import { UpdateProfileValidationSchema } from "../user.validation-schemas";

const updateProfileRouteSpecs = {
	detail: {
		summary: "Update current authenticated user profile",
		tags: [UserRoutesTag],
	},
	body: UpdateProfileValidationSchema,
	parse: "formdata",
} satisfies RouteSpecs;

const getFileExtension = (file: File) => {
	if (file.type === "image/webp") return "webp";
	return file.name.split(".").pop()?.toLowerCase() || "bin";
};

const removeStoredFiles = async (
	fileNames: Array<string | null | undefined>,
) => {
	const uniqueFileNames = Array.from(
		new Set(
			fileNames.filter((fileName): fileName is string => Boolean(fileName)),
		),
	);
	for (const fileName of uniqueFileNames) {
		try {
			await deleteFile({ fileName });
		} catch (error) {
			console.warn("Failed to remove previous profile image:", error);
		}
	}
};

const updateProfileRoute = new Elysia()
	.use(requireUserAuthentication)
	.put(
		"/user/update-profile",
		async ({ authenticatedUser, body }) => {
			const {
				username,
				fullName,
				bio,
				profilePicture,
				coverPicture,
				removeProfilePicture,
				removeCoverPicture,
			} = body;
			const normalizedUsername = username.trim();
			const shouldRemoveProfilePicture = removeProfilePicture === "true";
			const shouldRemoveCoverPicture = removeCoverPicture === "true";

			const existingUsernameUser = await prisma.user.findFirst({
				where: {
					username: normalizedUsername,
					NOT: { id: authenticatedUser.id },
				},
				select: { id: true },
			});
			const previousUser = await prisma.user.findUniqueOrThrow({
				where: { id: authenticatedUser.id },
				select: {
					id: true,
					lowQualityProfilePictureFileId: true,
					bestQualityProfilePictureFileId: true,
					lowQualityCoverPictureFileId: true,
					bestQualityCoverPictureFileId: true,
					lowQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					lowQualityCoverPictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityCoverPictureFile: {
						select: { id: true, filename: true },
					},
				},
			});

			if (existingUsernameUser) {
				throw new Exception({
					code: ExceptionCodes.username_already_exists,
					message: "This username is already taken",
					status: HttpStatus.CONFLICT.code,
				});
			}

			const timestamp = Date.now();
			let profilePictureFiles: {
				lowQualityFile: { id: string; filename: string };
				bestQualityFile: { id: string; filename: string };
			} | null = null;
			let coverPictureFiles: {
				lowQualityFile: { id: string; filename: string };
				bestQualityFile: { id: string; filename: string };
			} | null = null;

			if (profilePicture instanceof File) {
				const lowQualityProfilePictureFile = await compressProfileMediaFile({
					file: profilePicture,
					quality: 40,
				});
				const bestQualityProfilePictureFile = await compressProfileMediaFile({
					file: profilePicture,
					quality: 90,
				});
				const lowQualityProfilePictureFileName = `profile_${authenticatedUser.id}_low_${timestamp}.${getFileExtension(lowQualityProfilePictureFile)}`;
				const bestQualityProfilePictureFileName = `profile_${authenticatedUser.id}_best_${timestamp}.${getFileExtension(bestQualityProfilePictureFile)}`;

				await setFile({
					file: lowQualityProfilePictureFile,
					filename: lowQualityProfilePictureFileName,
				});
				await setFile({
					file: bestQualityProfilePictureFile,
					filename: bestQualityProfilePictureFileName,
				});
				const lowQualityFile = await prisma.file.create({
					data: {
						filename: lowQualityProfilePictureFileName,
						mimeType: lowQualityProfilePictureFile.type,
					},
					select: { id: true, filename: true },
				});
				const bestQualityFile = await prisma.file.create({
					data: {
						filename: bestQualityProfilePictureFileName,
						mimeType: bestQualityProfilePictureFile.type,
					},
					select: { id: true, filename: true },
				});

				profilePictureFiles = {
					lowQualityFile,
					bestQualityFile,
				};
			}

			if (coverPicture instanceof File) {
				const lowQualityCoverPictureFile = await compressProfileMediaFile({
					file: coverPicture,
					quality: 40,
				});
				const bestQualityCoverPictureFile = await compressProfileMediaFile({
					file: coverPicture,
					quality: 90,
				});
				const lowQualityCoverPictureFileName = `cover_${authenticatedUser.id}_low_${timestamp}.${getFileExtension(lowQualityCoverPictureFile)}`;
				const bestQualityCoverPictureFileName = `cover_${authenticatedUser.id}_best_${timestamp}.${getFileExtension(bestQualityCoverPictureFile)}`;

				await setFile({
					file: lowQualityCoverPictureFile,
					filename: lowQualityCoverPictureFileName,
				});
				await setFile({
					file: bestQualityCoverPictureFile,
					filename: bestQualityCoverPictureFileName,
				});
				const lowQualityFile = await prisma.file.create({
					data: {
						filename: lowQualityCoverPictureFileName,
						mimeType: lowQualityCoverPictureFile.type,
					},
					select: { id: true, filename: true },
				});
				const bestQualityFile = await prisma.file.create({
					data: {
						filename: bestQualityCoverPictureFileName,
						mimeType: bestQualityCoverPictureFile.type,
					},
					select: { id: true, filename: true },
				});

				coverPictureFiles = {
					lowQualityFile,
					bestQualityFile,
				};
			}

			const updateData: Prisma.UserUncheckedUpdateInput = {
				username: normalizedUsername,
				fullName: fullName.trim(),
				bio: bio?.trim() || null,
			};

			if (profilePictureFiles) {
				updateData.lowQualityProfilePictureFileId =
					profilePictureFiles.lowQualityFile.id;
				updateData.bestQualityProfilePictureFileId =
					profilePictureFiles.bestQualityFile.id;
			} else if (shouldRemoveProfilePicture) {
				updateData.lowQualityProfilePictureFileId = null;
				updateData.bestQualityProfilePictureFileId = null;
			}

			if (coverPictureFiles) {
				updateData.lowQualityCoverPictureFileId =
					coverPictureFiles.lowQualityFile.id;
				updateData.bestQualityCoverPictureFileId =
					coverPictureFiles.bestQualityFile.id;
			} else if (shouldRemoveCoverPicture) {
				updateData.lowQualityCoverPictureFileId = null;
				updateData.bestQualityCoverPictureFileId = null;
			}

			const updatedUser = await prisma.user.update({
				where: { id: authenticatedUser.id },
				data: updateData,
				select: {
					id: true,
					email: true,
					username: true,
					fullName: true,
					bio: true,
					lowQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityProfilePictureFile: {
						select: { id: true, filename: true },
					},
					lowQualityCoverPictureFile: {
						select: { id: true, filename: true },
					},
					bestQualityCoverPictureFile: {
						select: { id: true, filename: true },
					},
					postCount: true,
					followersCount: true,
					followingCount: true,
					createdAt: true,
					updatedAt: true,
				},
			});
			const previousFileNames = [
				profilePictureFiles || shouldRemoveProfilePicture
					? previousUser.lowQualityProfilePictureFile?.filename
					: null,
				profilePictureFiles || shouldRemoveProfilePicture
					? previousUser.bestQualityProfilePictureFile?.filename
					: null,
				coverPictureFiles || shouldRemoveCoverPicture
					? previousUser.lowQualityCoverPictureFile?.filename
					: null,
				coverPictureFiles || shouldRemoveCoverPicture
					? previousUser.bestQualityCoverPictureFile?.filename
					: null,
			];
			await removeStoredFiles(previousFileNames);

			const previousFileIds = [
				profilePictureFiles || shouldRemoveProfilePicture
					? previousUser.lowQualityProfilePictureFileId
					: null,
				profilePictureFiles || shouldRemoveProfilePicture
					? previousUser.bestQualityProfilePictureFileId
					: null,
				coverPictureFiles || shouldRemoveCoverPicture
					? previousUser.lowQualityCoverPictureFileId
					: null,
				coverPictureFiles || shouldRemoveCoverPicture
					? previousUser.bestQualityCoverPictureFileId
					: null,
			].filter((id): id is string => Boolean(id));
			if (previousFileIds.length > 0) {
				await prisma.file.deleteMany({
					where: { id: { in: previousFileIds } },
				});
			}

			return { user: updatedUser };
		},
		updateProfileRouteSpecs,
	);

export { updateProfileRoute };
