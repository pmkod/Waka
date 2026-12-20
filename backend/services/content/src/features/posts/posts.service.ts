import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { uniqueValues } from "@/core/functions/collection.functions";
import { PrismaService } from "@/core/prisma/prisma.service";
import {
	NotificationEventTypes,
	NotificationGroupKeyBuilder,
	NotificationServiceClient,
} from "@/core/service-clients/notification-service.client";
import { UserServiceClient } from "@/core/service-clients/user-service.client";
import type { Post, Prisma } from "@/generated/prisma/client";
import { PostMediaCompressionFormat, PostMediaTypes } from "./posts.constants";
import {
	type CreatePostBody,
	type CursorPaginationQuery,
	type GetFeedFollowingQuery,
	type SearchPostsQuery,
	type UploadedPostMedias,
	UploadedPostMediasSchema,
} from "./posts.validation-schemas";
import { PostMediaCompressionService } from "./services/post-media-compression.service";
import {
	PostMediaFilesService,
	postMediaWithFileIdsSelect,
} from "./services/post-media-files.service";
import { PostMediaStorageService } from "./services/post-media-storage.service";

const postBaseSelect = {
	id: true,
	authorId: true,
	text: true,
	exists: true,
	likesCount: true,
	commentsCount: true,
	createdAt: true,
	updatedAt: true,
	medias: {
		select: postMediaWithFileIdsSelect,
		orderBy: { position: "asc" },
	},
} satisfies Prisma.PostSelect;

@Injectable()
export class PostsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly userServiceClient: UserServiceClient,
		private readonly notificationServiceClient: NotificationServiceClient,
		private readonly postMediaCompressionService: PostMediaCompressionService,
		private readonly postMediaFilesService: PostMediaFilesService,
		private readonly postMediaStorageService: PostMediaStorageService,
	) {}

	async createPost(
		authenticatedUserId: string,
		body: CreatePostBody,
		rawFiles: Express.Multer.File[] = [],
	) {
		const parsedMedias = UploadedPostMediasSchema.safeParse(rawFiles);
		if (!parsedMedias.success) {
			const message = parsedMedias.error.issues
				.map((issue) => issue.message)
				.join("; ");
			throw new AppException({
				code: ExceptionCodes.validation_error,
				message,
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const medias: UploadedPostMedias = parsedMedias.data;
		const { text } = body;

		if (!text && medias.length === 0) {
			throw new AppException({
				code: ExceptionCodes.validation_error,
				message: "Add text or at least one media file.",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const { user: author } =
			await this.userServiceClient.fetchActiveUser(authenticatedUserId);
		const postId = crypto.randomUUID();
		const uploadedFiles: string[] = [];
		let createdPost: Prisma.PostGetPayload<{
			include: { medias: { orderBy: { position: "asc" } } };
		}>;

		try {
			const mediaRecords: {
				position: number;
				mediaType: string;
				lowQualityFile: { filename: string; mimeType: string };
				highQualityFile: { filename: string; mimeType: string };
			}[] = [];

			for (const [index, media] of medias.entries()) {
				const isVideo = media.mimetype.startsWith("video/");
				const lowQualityFile = isVideo
					? { buffer: media.buffer, mimeType: media.mimetype }
					: await this.postMediaCompressionService.compressPostMediaFile({
							buffer: media.buffer,
							mimeType: media.mimetype,
							quality: 50,
						});
				const extensions: Record<string, string> = {
					"video/mp4": "mp4",
					"video/webm": "webm",
					"video/ogg": "ogg",
					"image/jpeg": "jpg",
					"image/png": "png",
					"image/webp": "webp",
				};
				const lowFilename = `post_${postId}_low_${index}.${extensions[lowQualityFile.mimeType] ?? PostMediaCompressionFormat.ext}`;
				const highFilename = `post_${postId}_high_${index}.${extensions[media.mimetype]}`;

				for (const [fileBuffer, filename] of [
					[lowQualityFile.buffer, lowFilename],
					[media.buffer, highFilename],
				] as const) {
					uploadedFiles.push(filename);
					await this.postMediaStorageService.setPostMediaFile({
						file: fileBuffer,
						filename,
					});
				}
				mediaRecords.push({
					position: index + 1,
					mediaType: isVideo ? PostMediaTypes.VIDEO : PostMediaTypes.IMAGE,
					lowQualityFile: {
						filename: lowFilename,
						mimeType: lowQualityFile.mimeType,
					},
					highQualityFile: {
						filename: highFilename,
						mimeType: media.mimetype,
					},
				});
			}

			createdPost = await this.prisma.$transaction(async (transaction) => {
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
				uploadedFiles.map((fileName) =>
					this.postMediaStorageService.deletePostMediaFile({ fileName }),
				),
			);
			throw error;
		}

		const [postToSend] = await this.postMediaFilesService.hydratePostMediaFiles(
			[createdPost],
		);
		await this.userServiceClient.updatePostCount({
			userId: authenticatedUserId,
			delta: 1,
		});

		return {
			message: "Post created successfully",
			post: {
				...postToSend,
				author,
				isLikedByAuthenticatedUser: false,
				isBookmarkedByAuthenticatedUser: false,
			},
		};
	}

	async deletePost(authenticatedUserId: string, postId: string) {
		await this.prisma.post.update({
			where: { id: postId, authorId: authenticatedUserId, exists: true },
			data: { exists: false },
		});

		await this.userServiceClient.updatePostCount({
			userId: authenticatedUserId,
			delta: -1,
		});

		return { message: "Post deleted successfully" };
	}

	async getFeedFollowing(
		authenticatedUserId: string | undefined,
		query: GetFeedFollowingQuery,
	) {
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 10, 1),
			50,
		);

		let targetAuthorIds: string[] | undefined;
		if (query.authorId) {
			if (authenticatedUserId) {
				const relationships =
					await this.userServiceClient.checkBlockRelationships(
						authenticatedUserId,
						[query.authorId],
					);
				if (
					relationships.blockedUserIds.includes(query.authorId) ||
					relationships.blockedByUserIds.includes(query.authorId)
				) {
					return {
						posts: [],
						pagination: { nextCursor: null, hasNextPage: false, limit },
					};
				}
			}
			targetAuthorIds = [query.authorId];
		} else if (authenticatedUserId) {
			const { userIds: followingIds } =
				await this.userServiceClient.fetchFollowingIds(authenticatedUserId);
			let hiddenUserIds = new Set<string>();
			if (followingIds.length > 0) {
				const relationships =
					await this.userServiceClient.checkBlockRelationships(
						authenticatedUserId,
						followingIds,
					);
				hiddenUserIds = new Set([
					...relationships.blockedUserIds,
					...relationships.blockedByUserIds,
				]);
			}
			const allowedFollowingIds = followingIds.filter(
				(id) => !hiddenUserIds.has(id),
			);
			targetAuthorIds = [authenticatedUserId, ...allowedFollowingIds];
		} else {
			return {
				posts: [],
				pagination: { nextCursor: null, hasNextPage: false, limit },
			};
		}

		if (targetAuthorIds.length === 0) {
			return {
				posts: [],
				pagination: { nextCursor: null, hasNextPage: false, limit },
			};
		}

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const cursorCondition = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				}
			: undefined;

		const posts = await this.prisma.post.findMany({
			where: {
				exists: true,
				authorId: { in: targetAuthorIds },
				...(cursorCondition ? cursorCondition : {}),
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: postBaseSelect,
		});

		const hasNextPage = posts.length > limit;
		const items = hasNextPage ? posts.slice(0, limit) : posts;
		const lastItem = items.at(-1);
		const hydratedItems =
			await this.postMediaFilesService.hydratePostMediaFiles(items);
		const nextCursor =
			hasNextPage && lastItem
				? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
				: null;

		const postIds = items.map((post) => post.id);
		const authorIds = uniqueValues(items.map((post) => post.authorId));

		const { users: authors } =
			await this.userServiceClient.fetchActiveUsersBatch(authorIds);
		const likedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.postLike.findMany({
							where: {
								authorId: authenticatedUserId,
								postId: { in: postIds },
							},
							select: { postId: true },
						})
					).map((like) => like.postId)
				: [];
		const bookmarkedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.bookmark.findMany({
							where: {
								ownerId: authenticatedUserId,
								postId: { in: postIds },
								collectionItems: { some: {} },
							},
							select: { postId: true },
						})
					).map((bookmark) => bookmark.postId)
				: [];

		return {
			posts: hydratedItems.map((post) => ({
				...post,
				isLikedByAuthenticatedUser: likedPostIds.includes(post.id),
				isBookmarkedByAuthenticatedUser: bookmarkedPostIds.includes(post.id),
				author: authors.find((author) => author.id === post.authorId) ?? null,
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async searchPosts(
		authenticatedUserId: string | undefined,
		query: SearchPostsQuery,
	) {
		const search = query.q.trim();
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 10, 1),
			50,
		);

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const pageSize = limit + 1;
		const posts: Prisma.PostGetPayload<{
			select: typeof postBaseSelect;
		}>[] = [];
		let candidateCursorDate = hasValidCursor ? cursorDate : null;
		let candidateCursorId = hasValidCursor ? query.cursorId : undefined;
		let reachedEnd = false;

		while (posts.length < pageSize && !reachedEnd) {
			const candidateCursorCondition =
				candidateCursorDate && candidateCursorId
					? {
							OR: [
								{ createdAt: { lt: candidateCursorDate } },
								{
									createdAt: candidateCursorDate,
									id: { lt: candidateCursorId },
								},
							],
						}
					: undefined;
			const candidates = await this.prisma.post.findMany({
				where: {
					exists: true,
					...(search
						? { text: { contains: search, mode: "insensitive" } }
						: {}),
					...(candidateCursorCondition ? candidateCursorCondition : {}),
				},
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: pageSize,
				select: postBaseSelect,
			});

			if (candidates.length === 0) {
				reachedEnd = true;
				continue;
			}

			let hiddenUserIds = new Set<string>();
			if (authenticatedUserId) {
				const relationships =
					await this.userServiceClient.checkBlockRelationships(
						authenticatedUserId,
						uniqueValues(candidates.map((post) => post.authorId)),
					);
				hiddenUserIds = new Set([
					...relationships.blockedUserIds,
					...relationships.blockedByUserIds,
				]);
			}

			posts.push(
				...candidates.filter((post) => !hiddenUserIds.has(post.authorId)),
			);
			const lastCandidate = candidates.at(-1);
			if (lastCandidate) {
				candidateCursorDate = lastCandidate.createdAt;
				candidateCursorId = lastCandidate.id;
			}
			reachedEnd = candidates.length < pageSize;
		}

		const pagePosts = posts.slice(0, pageSize);
		const hasNextPage = pagePosts.length > limit;
		const items = hasNextPage ? pagePosts.slice(0, limit) : pagePosts;
		const lastItem = items.at(-1);
		const hydratedItems =
			await this.postMediaFilesService.hydratePostMediaFiles(items);
		const nextCursor =
			hasNextPage && lastItem
				? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
				: null;

		const postIds = items.map((post) => post.id);
		const authorIds = uniqueValues(items.map((post) => post.authorId));

		const { users: authors } =
			await this.userServiceClient.fetchActiveUsersBatch(authorIds);
		const likedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.postLike.findMany({
							where: {
								authorId: authenticatedUserId,
								postId: { in: postIds },
							},
							select: { postId: true },
						})
					).map((like) => like.postId)
				: [];
		const bookmarkedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.bookmark.findMany({
							where: {
								ownerId: authenticatedUserId,
								postId: { in: postIds },
								collectionItems: { some: {} },
							},
							select: { postId: true },
						})
					).map((bookmark) => bookmark.postId)
				: [];

		return {
			posts: hydratedItems.map((post) => ({
				...post,
				isLikedByAuthenticatedUser: likedPostIds.includes(post.id),
				isBookmarkedByAuthenticatedUser: bookmarkedPostIds.includes(post.id),
				author: authors.find((author) => author.id === post.authorId) ?? null,
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async getUserPosts(
		authenticatedUserId: string | undefined,
		userId: string,
		query: CursorPaginationQuery,
	) {
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 10, 1),
			50,
		);

		if (authenticatedUserId) {
			const relationships =
				await this.userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[userId],
				);
			if (
				relationships.blockedUserIds.includes(userId) ||
				relationships.blockedByUserIds.includes(userId)
			) {
				return {
					posts: [],
					pagination: { nextCursor: null, hasNextPage: false, limit },
				};
			}
		}

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const cursorCondition = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				}
			: undefined;

		const posts = await this.prisma.post.findMany({
			where: {
				exists: true,
				authorId: userId,
				...(cursorCondition ? cursorCondition : {}),
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: postBaseSelect,
		});

		const hasNextPage = posts.length > limit;
		const items = hasNextPage ? posts.slice(0, limit) : posts;
		const lastItem = items.at(-1);
		const hydratedItems =
			await this.postMediaFilesService.hydratePostMediaFiles(items);
		const nextCursor =
			hasNextPage && lastItem
				? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
				: null;

		const postIds = items.map((post) => post.id);
		const singleAuthor =
			items.length > 0
				? (await this.userServiceClient.fetchActiveUser(userId)).user
				: null;
		const likedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.postLike.findMany({
							where: {
								authorId: authenticatedUserId,
								postId: { in: postIds },
							},
							select: { postId: true },
						})
					).map((like) => like.postId)
				: [];
		const bookmarkedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.bookmark.findMany({
							where: {
								ownerId: authenticatedUserId,
								postId: { in: postIds },
								collectionItems: { some: {} },
							},
							select: { postId: true },
						})
					).map((bookmark) => bookmark.postId)
				: [];

		return {
			posts: hydratedItems.map((post) => ({
				...post,
				isLikedByAuthenticatedUser: likedPostIds.includes(post.id),
				isBookmarkedByAuthenticatedUser: bookmarkedPostIds.includes(post.id),
				author: singleAuthor,
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async getUserLikedPosts(
		authenticatedUserId: string | undefined,
		userId: string,
		query: CursorPaginationQuery,
	) {
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 10, 1),
			50,
		);

		if (authenticatedUserId) {
			const relationships =
				await this.userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[userId],
				);
			if (
				relationships.blockedUserIds.includes(userId) ||
				relationships.blockedByUserIds.includes(userId)
			) {
				return {
					posts: [],
					pagination: { nextCursor: null, hasNextPage: false, limit },
				};
			}
		}

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const pageSize = limit + 1;
		const posts: Prisma.PostGetPayload<{
			select: typeof postBaseSelect;
		}>[] = [];
		let candidateCursorDate = hasValidCursor ? cursorDate : null;
		let candidateCursorId = hasValidCursor ? query.cursorId : undefined;
		let reachedEnd = false;

		while (posts.length < pageSize && !reachedEnd) {
			const candidateCursorCondition =
				candidateCursorDate && candidateCursorId
					? {
							OR: [
								{ createdAt: { lt: candidateCursorDate } },
								{
									createdAt: candidateCursorDate,
									id: { lt: candidateCursorId },
								},
							],
						}
					: undefined;
			const candidates = await this.prisma.post.findMany({
				where: {
					exists: true,
					postLikes: { some: { authorId: userId } },
					...(candidateCursorCondition ? candidateCursorCondition : {}),
				},
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				take: pageSize,
				select: postBaseSelect,
			});

			if (candidates.length === 0) {
				reachedEnd = true;
				continue;
			}

			let hiddenUserIds = new Set<string>();
			if (authenticatedUserId) {
				const relationships =
					await this.userServiceClient.checkBlockRelationships(
						authenticatedUserId,
						uniqueValues(candidates.map((post) => post.authorId)),
					);
				hiddenUserIds = new Set([
					...relationships.blockedUserIds,
					...relationships.blockedByUserIds,
				]);
			}

			posts.push(
				...candidates.filter((post) => !hiddenUserIds.has(post.authorId)),
			);
			const lastCandidate = candidates.at(-1);
			if (lastCandidate) {
				candidateCursorDate = lastCandidate.createdAt;
				candidateCursorId = lastCandidate.id;
			}
			reachedEnd = candidates.length < pageSize;
		}

		const pagePosts = posts.slice(0, pageSize);
		const hasNextPage = pagePosts.length > limit;
		const items = hasNextPage ? pagePosts.slice(0, limit) : pagePosts;
		const lastItem = items.at(-1);
		const hydratedItems =
			await this.postMediaFilesService.hydratePostMediaFiles(items);
		const nextCursor =
			hasNextPage && lastItem
				? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
				: null;

		const postIds = items.map((post) => post.id);
		const authorIds = uniqueValues(items.map((post) => post.authorId));
		const isSameUser = Boolean(
			authenticatedUserId && authenticatedUserId === userId,
		);

		const { users: authors } =
			await this.userServiceClient.fetchActiveUsersBatch(authorIds);
		const likedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? isSameUser
					? postIds
					: (
							await this.prisma.postLike.findMany({
								where: {
									authorId: authenticatedUserId,
									postId: { in: postIds },
								},
								select: { postId: true },
							})
						).map((like) => like.postId)
				: [];
		const bookmarkedPostIds: string[] =
			authenticatedUserId && postIds.length > 0
				? (
						await this.prisma.bookmark.findMany({
							where: {
								ownerId: authenticatedUserId,
								postId: { in: postIds },
								collectionItems: { some: {} },
							},
							select: { postId: true },
						})
					).map((bookmark) => bookmark.postId)
				: [];

		return {
			posts: hydratedItems.map((post) => ({
				...post,
				isLikedByAuthenticatedUser: likedPostIds.includes(post.id),
				isBookmarkedByAuthenticatedUser: bookmarkedPostIds.includes(post.id),
				author: authors.find((author) => author.id === post.authorId) ?? null,
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async getPostById(authenticatedUserId: string | undefined, id: string) {
		const post = await this.prisma.post.findFirst({
			where: { id, exists: true },
			select: postBaseSelect,
		});

		if (!post) {
			throw new AppException({
				code: ExceptionCodes.post_not_found,
				message: "Post not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		const [hydratedPost] =
			await this.postMediaFilesService.hydratePostMediaFiles([post]);

		if (authenticatedUserId && authenticatedUserId !== post.authorId) {
			const relationships =
				await this.userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[post.authorId],
				);
			if (
				relationships.blockedUserIds.includes(post.authorId) ||
				relationships.blockedByUserIds.includes(post.authorId)
			) {
				throw new AppException({
					code: ExceptionCodes.post_not_found,
					message: "Post not found",
					status: HttpStatus.NOT_FOUND,
				});
			}
		}

		const like = authenticatedUserId
			? await this.prisma.postLike.findUnique({
					where: {
						postId_authorId: {
							postId: id,
							authorId: authenticatedUserId,
						},
					},
					select: { postId: true },
				})
			: null;
		const bookmark = authenticatedUserId
			? await this.prisma.bookmark.findUnique({
					where: {
						postId_ownerId: {
							postId: id,
							ownerId: authenticatedUserId,
						},
					},
					select: {
						postId: true,
						collectionItems: { select: { collectionId: true } },
					},
				})
			: null;
		const { user: author } = await this.userServiceClient.fetchActiveUser(
			post.authorId,
		);

		return {
			post: {
				...hydratedPost,
				isLikedByAuthenticatedUser: Boolean(like),
				isBookmarkedByAuthenticatedUser: Boolean(
					bookmark?.collectionItems.length,
				),
				author,
			},
		};
	}

	async likePost(authenticatedUserId: string, postId: string) {
		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { id: true, authorId: true, likesCount: true },
		});

		if (!post) {
			throw new AppException({
				code: ExceptionCodes.post_not_found,
				message: "Post not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		let postToSend: Pick<Post, "id" | "likesCount"> | null = {
			id: post.id,
			likesCount: post.likesCount,
		};

		const existingLike = await this.prisma.postLike.findUnique({
			where: {
				postId_authorId: { postId, authorId: authenticatedUserId },
			},
			select: { postId: true },
		});
		let createdLike = false;
		if (!existingLike) {
			try {
				const [, updatedPost] = await this.prisma.$transaction([
					this.prisma.postLike.create({
						data: { postId, authorId: authenticatedUserId },
					}),
					this.prisma.post.update({
						where: { id: postId, exists: true },
						data: { likesCount: { increment: 1 } },
						select: { id: true, likesCount: true },
					}),
				]);
				postToSend = updatedPost;
				createdLike = true;
			} catch (_error) {
				postToSend = await this.prisma.post.findFirst({
					where: { id: postId, exists: true },
					select: { id: true, likesCount: true },
				});
			}
		}

		if (createdLike) {
			await this.notificationServiceClient.createNotification({
				recipientId: post.authorId,
				initiatorId: authenticatedUserId,
				eventType: NotificationEventTypes.POST_LIKE,
				targetId: postId,
				groupKey: NotificationGroupKeyBuilder.buildPostLike(postId),
			});
		}

		return { message: "Post liked", post: postToSend };
	}

	async unlikePost(authenticatedUserId: string, postId: string) {
		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { id: true, authorId: true, likesCount: true },
		});

		if (!post) {
			throw new AppException({
				code: ExceptionCodes.post_not_found,
				message: "Post not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		let postToSend: Pick<Post, "id" | "likesCount"> | null = {
			id: post.id,
			likesCount: post.likesCount,
		};
		const existingLike = await this.prisma.postLike.findUnique({
			where: {
				postId_authorId: { postId, authorId: authenticatedUserId },
			},
			select: { postId: true },
		});
		if (existingLike) {
			const [, updatedPost] = await this.prisma.$transaction([
				this.prisma.postLike.delete({
					where: {
						postId_authorId: { postId, authorId: authenticatedUserId },
					},
				}),
				this.prisma.post.update({
					where: { id: postId, exists: true },
					data: { likesCount: { decrement: 1 } },
					select: { id: true, likesCount: true },
				}),
			]);
			postToSend = updatedPost;
			await this.notificationServiceClient.removeNotification({
				eventType: NotificationEventTypes.POST_LIKE,
				recipientId: post.authorId,
				initiatorId: authenticatedUserId,
				targetId: postId,
				groupKey: NotificationGroupKeyBuilder.buildPostLike(postId),
			});
		}

		return { message: "Post unliked", post: postToSend };
	}

	async getPostLikes(authenticatedUserId: string | undefined, postId: string) {
		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { authorId: true },
		});
		if (!post) {
			return { count: 0, likes: [] };
		}
		if (authenticatedUserId && authenticatedUserId !== post.authorId) {
			const relationships =
				await this.userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[post.authorId],
				);
			if (
				relationships.blockedUserIds.includes(post.authorId) ||
				relationships.blockedByUserIds.includes(post.authorId)
			) {
				return { count: 0, likes: [] };
			}
		}

		const likes = await this.prisma.postLike.findMany({
			where: { postId },
			orderBy: { createdAt: "desc" },
			select: {
				authorId: true,
				createdAt: true,
			},
		});
		const count = await this.prisma.postLike.count({ where: { postId } });

		return {
			count,
			likes: likes.map((like) => ({ id: like.authorId, ...like })),
		};
	}
}
