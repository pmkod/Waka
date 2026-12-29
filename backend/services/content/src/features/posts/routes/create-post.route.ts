import { Elysia } from "elysia";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import { deleteFile } from "@/core/services/storage.service";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import type { Prisma } from "@/generated/prisma/client";
import {
	PostMediaCompressionFormat,
	PostMediaTypes,
	PostsRoutesTag,
} from "../posts.constants";
import { CreatePostRequestBody } from "../posts.validation-schemas";
import { compressPostMediaFile } from "../services/post-media-compression.service";
import { hydratePostMediaFiles } from "../services/post-media-files.service";
import { setPostMediaFile } from "../services/post-media-storage.service";

const createPostRouteSpecs = {
	detail: {
		summary: "Create post",
		tags: [PostsRoutesTag],
	},
	body: CreatePostRequestBody,
	parse: "formdata",
} satisfies RouteSpecs;

const createPostRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/content/create-post",
		async ({ authenticatedUser, body, set }) => {
			const authenticatedUserId = authenticatedUser.id;
			const { text, medias } = body;

			const { user: author } =
				await userServiceClient.fetchActiveUser(authenticatedUserId);
			const postId = crypto.randomUUID();
			const uploadedFiles: string[] = [];
			let createdPost;
			try {
				const mediaRecords: {
					position: number;
					mediaType: string;
					lowQualityFile: { filename: string; mimeType: string };
					highQualityFile: { filename: string; mimeType: string };
				}[] = [];
				for (const [index, media] of medias.entries()) {
					const isVideo = media.type.startsWith("video/");
					const lowQualityFile = isVideo
						? media
						: await compressPostMediaFile({ file: media, quality: 50 });
					const extensions: Record<string, string> = {
						"video/mp4": "mp4",
						"video/webm": "webm",
						"video/ogg": "ogg",
						"image/jpeg": "jpg",
						"image/png": "png",
						"image/webp": "webp",
					};
					const lowFilename = `post_${postId}_low_${index}.${extensions[lowQualityFile.type] ?? PostMediaCompressionFormat.ext}`;
					const highFilename = `post_${postId}_high_${index}.${extensions[media.type]}`;
					for (const [file, filename] of [
						[lowQualityFile, lowFilename],
						[media, highFilename],
					] as const) {
						uploadedFiles.push(filename);
						await setPostMediaFile({ file, filename });
					}
					mediaRecords.push({
						position: index + 1,
						mediaType: isVideo ? PostMediaTypes.VIDEO : PostMediaTypes.IMAGE,
						lowQualityFile: {
							filename: lowFilename,
							mimeType: lowQualityFile.type,
						},
						highQualityFile: {
							filename: highFilename,
							mimeType: media.type,
						},
					});
				}
				// Publish only once every media upload succeeds. Database writes stay atomic.
				createdPost = await prisma.$transaction(async (transaction) => {
					const mediasWithFileIds: Prisma.PostMediaCreateWithoutPostInput[] = [];
					for (const mediaRecord of mediaRecords) {
						const lowQualityFile = await transaction.file.create({
							data: mediaRecord.lowQualityFile,
							select: { id: true },
						});
						const highQualityFile = await transaction.file.create({
							data: mediaRecord.highQualityFile,
							select: { id: true },
						});
						mediasWithFileIds.push({
							position: mediaRecord.position,
							mediaType: mediaRecord.mediaType,
							lowQualityFileId: lowQualityFile.id,
							highQualityFileId: highQualityFile.id,
						});
					}

					return transaction.post.create({
						data: {
							id: postId,
							authorId: authenticatedUserId,
							text,
							medias: { create: mediasWithFileIds },
						},
						include: {
							medias: { orderBy: { position: "asc" } },
						},
					});
				});
			} catch (error) {
				await Promise.allSettled(
					uploadedFiles.map((fileName) => deleteFile({ fileName })),
				);
				throw error;
			}
			const [postToSend] = await hydratePostMediaFiles([createdPost]);
			await userServiceClient.updatePostCount({
				userId: authenticatedUserId,
				delta: 1,
			});

			set.status = HttpStatus.CREATED.code;
			return {
				message: "Post created successfully",
				post: {
					...postToSend,
					author,
					isLikedByAuthenticatedUser: false,
					isBookmarkedByAuthenticatedUser: false,
				},
			};
		},
		createPostRouteSpecs,
	);

export { createPostRoute };
