import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { uniqueValues } from "@/core/functions/collection.functions";
import { PrismaService } from "@/core/prisma/prisma.service";
import { UserServiceClient } from "@/core/service-clients/user-service.client";
import {
	PostMediaFilesService,
	postMediaWithFileIdsSelect,
} from "@/features/posts/services/post-media-files.service";
import { Prisma } from "@/generated/prisma/client";
import type {
	CreateBookmarkCollectionInput,
	GetBookmarksQuery,
	GetMyCollectionsQuery,
	UpdateBookmarkCollectionInput,
} from "./bookmarks.validation-schemas";

const bookmarkedPostSelect = {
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
export class BookmarksService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly userServiceClient: UserServiceClient,
		private readonly postMediaFilesService: PostMediaFilesService,
	) {}

	async addBookmark(
		ownerId: string,
		postId: string,
		bookmarkCollectionId: string,
	) {
		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { id: true },
		});
		const collection = await this.prisma.bookmarkCollection.findFirst({
			where: { id: bookmarkCollectionId, ownerId },
			select: { id: true },
		});
		if (!post) {
			throw new AppException({
				code: ExceptionCodes.post_not_found,
				message: "Post not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		if (!collection) {
			throw new AppException({
				code: ExceptionCodes.collection_not_found,
				message: "Collection not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		await this.prisma.$transaction(async (tx) => {
			await tx.bookmark.upsert({
				where: { postId_ownerId: { postId, ownerId } },
				create: { postId, ownerId },
				update: {},
			});

			await tx.bookmarkCollectionItem.upsert({
				where: {
					collectionId_postId_ownerId: {
						collectionId: bookmarkCollectionId,
						postId,
						ownerId,
					},
				},
				create: {
					collectionId: bookmarkCollectionId,
					postId,
					ownerId,
				},
				update: {},
			});
		});

		return {
			message: "Post added to collection",
			post: {
				id: post.id,
				isBookmarkedByAuthenticatedUser: true,
			},
		};
	}

	async removeBookmark(
		ownerId: string,
		postId: string,
		bookmarkCollectionId: string,
	) {
		const collection = await this.prisma.bookmarkCollection.findFirst({
			where: { id: bookmarkCollectionId, ownerId },
			select: { id: true },
		});
		if (!collection) {
			throw new AppException({
				code: ExceptionCodes.collection_not_found,
				message: "Collection not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const isBookmarked = await this.prisma.$transaction(async (tx) => {
			const bookmark = await tx.bookmark.findUnique({
				where: { postId_ownerId: { postId, ownerId } },
				select: { postId: true },
			});
			if (!bookmark) return false;

			await tx.bookmarkCollectionItem.deleteMany({
				where: {
					collectionId: bookmarkCollectionId,
					postId,
					ownerId,
				},
			});

			const remainingCollectionItems = await tx.bookmarkCollectionItem.count({
				where: { postId, ownerId },
			});
			if (remainingCollectionItems === 0) {
				await tx.bookmark.delete({
					where: { postId_ownerId: { postId, ownerId } },
				});
				return false;
			}

			return true;
		});

		return {
			message: "Post removed from collection",
			post: {
				id: postId,
				isBookmarkedByAuthenticatedUser: isBookmarked,
			},
		};
	}

	async getBookmarks(ownerId: string, query: GetBookmarksQuery) {
		if (query.bookmarkCollectionId) {
			const collection = await this.prisma.bookmarkCollection.findFirst({
				where: {
					id: query.bookmarkCollectionId,
					ownerId,
				},
				select: { id: true },
			});
			if (!collection) {
				throw new AppException({
					code: ExceptionCodes.collection_not_found,
					message: "Collection not found",
					status: HttpStatus.NOT_FOUND,
				});
			}
		}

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
		const bookmarkCursorCondition = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, postId: { lt: query.cursorId } },
					],
				}
			: undefined;
		const collectionItemCursorCondition = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{
							createdAt: cursorDate,
							postId: { lt: query.cursorId },
						},
					],
				}
			: undefined;

		const bookmarkEntries = query.bookmarkCollectionId
			? (
					await this.prisma.bookmarkCollectionItem.findMany({
						where: {
							collectionId: query.bookmarkCollectionId,
							bookmark: {
								ownerId,
								post: { exists: true },
							},
							...(collectionItemCursorCondition
								? collectionItemCursorCondition
								: {}),
						},
						orderBy: [{ createdAt: "desc" }, { postId: "desc" }],
						take: limit + 1,
						select: {
							postId: true,
							createdAt: true,
							bookmark: {
								select: { post: { select: bookmarkedPostSelect } },
							},
						},
					})
				).map((item) => ({
					cursorId: item.postId,
					cursorCreatedAt: item.createdAt,
					post: item.bookmark.post,
				}))
			: (
					await this.prisma.bookmark.findMany({
						where: {
							ownerId,
							collectionItems: { some: {} },
							post: { exists: true },
							...(bookmarkCursorCondition ? bookmarkCursorCondition : {}),
						},
						orderBy: [{ createdAt: "desc" }, { postId: "desc" }],
						take: limit + 1,
						select: {
							postId: true,
							createdAt: true,
							post: { select: bookmarkedPostSelect },
						},
					})
				).map((bookmark) => ({
					cursorId: bookmark.postId,
					cursorCreatedAt: bookmark.createdAt,
					post: bookmark.post,
				}));

		const hasNextPage = bookmarkEntries.length > limit;
		const items = hasNextPage
			? bookmarkEntries.slice(0, limit)
			: bookmarkEntries;
		const hydratedPosts =
			await this.postMediaFilesService.hydratePostMediaFiles(
				items.map(({ post }) => post),
			);
		const lastItem = items.at(-1);
		const nextCursor =
			hasNextPage && lastItem
				? {
						id: lastItem.cursorId,
						createdAt: lastItem.cursorCreatedAt.toISOString(),
					}
				: null;

		const postIds = items.map(({ post }) => post.id);
		const authorIds = uniqueValues(items.map(({ post }) => post.authorId));

		const { users: authors } =
			await this.userServiceClient.fetchActiveUsersBatch(authorIds);
		const likedPostIds: string[] =
			postIds.length > 0
				? (
						await this.prisma.postLike.findMany({
							where: { authorId: ownerId, postId: { in: postIds } },
							select: { postId: true },
						})
					).map((like) => like.postId)
				: [];

		return {
			posts: hydratedPosts.map((post) => ({
				...post,
				isLikedByAuthenticatedUser: likedPostIds.includes(post.id),
				isBookmarkedByAuthenticatedUser: true,
				author: authors.find((author) => author.id === post.authorId) ?? null,
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async createCollection(ownerId: string, body: CreateBookmarkCollectionInput) {
		try {
			const collection = await this.prisma.bookmarkCollection.create({
				data: { ...body, ownerId },
			});
			return {
				bookmarkCollection: { ...collection, bookmarksCount: 0 },
			};
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2002"
			) {
				throw new AppException({
					code: ExceptionCodes.collection_name_already_exists,
					message: "A collection with this name already exists",
					status: HttpStatus.CONFLICT,
				});
			}
			throw error;
		}
	}

	async editCollection(
		ownerId: string,
		collectionId: string,
		body: UpdateBookmarkCollectionInput,
	) {
		const collection = await this.prisma.bookmarkCollection.findFirst({
			where: { id: collectionId, ownerId },
			select: { id: true },
		});
		if (!collection) {
			throw new AppException({
				code: ExceptionCodes.collection_not_found,
				message: "Collection not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		try {
			const updatedCollection = await this.prisma.bookmarkCollection.update({
				where: { id: collection.id },
				data: body,
				select: {
					id: true,
					ownerId: true,
					name: true,
					description: true,
					createdAt: true,
					updatedAt: true,
					_count: {
						select: {
							items: { where: { bookmark: { post: { exists: true } } } },
						},
					},
				},
			});

			const { _count, ...result } = updatedCollection;
			return {
				bookmarkCollection: { ...result, bookmarksCount: _count.items },
			};
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2002"
			) {
				throw new AppException({
					code: ExceptionCodes.collection_name_already_exists,
					message: "A collection with this name already exists",
					status: HttpStatus.CONFLICT,
				});
			}
			throw error;
		}
	}

	async getMyCollections(ownerId: string, query: GetMyCollectionsQuery) {
		const searchQuery = query.q?.trim();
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
		const cursorCondition = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				}
			: undefined;

		const collections = await this.prisma.bookmarkCollection.findMany({
			where: {
				ownerId,
				...(searchQuery
					? { name: { contains: searchQuery, mode: "insensitive" as const } }
					: {}),
				...(cursorCondition ? cursorCondition : {}),
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: {
				id: true,
				ownerId: true,
				name: true,
				description: true,
				createdAt: true,
				updatedAt: true,
				_count: {
					select: {
						items: { where: { bookmark: { post: { exists: true } } } },
					},
				},
			},
		});
		const hasNextPage = collections.length > limit;
		const items = hasNextPage ? collections.slice(0, limit) : collections;
		const lastItem = items.at(-1);
		const nextCursor =
			hasNextPage && lastItem
				? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
				: null;
		const collectionIds = items.map((collection) => collection.id);
		const selectedCollectionIds: string[] =
			query.postId && collectionIds.length > 0
				? (
						await this.prisma.bookmarkCollectionItem.findMany({
							where: {
								collectionId: { in: collectionIds },
								bookmark: {
									postId: query.postId,
									ownerId,
								},
							},
							select: { collectionId: true },
						})
					).map((item) => item.collectionId)
				: [];

		return {
			bookmarkCollections: items.map(({ _count, ...collection }) => ({
				...collection,
				bookmarksCount: _count.items,
				isPostInCollection: selectedCollectionIds.includes(collection.id),
			})),
			pagination: { nextCursor, hasNextPage, limit },
		};
	}

	async deleteCollection(ownerId: string, collectionId: string) {
		const collection = await this.prisma.bookmarkCollection.findFirst({
			where: { id: collectionId, ownerId },
			select: { id: true },
		});
		if (!collection) {
			throw new AppException({
				code: ExceptionCodes.collection_not_found,
				message: "Collection not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const unbookmarkedPostIds = await this.prisma.$transaction(async (tx) => {
			const collectionItems = await tx.bookmarkCollectionItem.findMany({
				where: { collectionId: collection.id },
				select: {
					postId: true,
					bookmark: {
						select: {
							postId: true,
							_count: { select: { collectionItems: true } },
						},
					},
				},
			});

			await tx.bookmarkCollection.delete({
				where: { id: collection.id },
			});

			if (collectionItems.length > 0) {
				await tx.bookmark.deleteMany({
					where: {
						postId: { in: collectionItems.map((item) => item.postId) },
						ownerId,
						collectionItems: { none: {} },
					},
				});
			}

			return collectionItems
				.filter((item) => item.bookmark._count.collectionItems === 1)
				.map((item) => item.bookmark.postId);
		});

		return {
			message: "Collection deleted successfully",
			unbookmarkedPostIds,
		};
	}
}
