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
import type { Prisma } from "@/generated/prisma/client";
import type { CreateCommentInput, GetCommentsQuery } from "./comments.validation-schemas";

const commentSelect = {
	id: true,
	postId: true,
	authorId: true,
	parentId: true,
	content: true,
	likesCount: true,
	repliesCount: true,
	exists: true,
	createdAt: true,
	updatedAt: true,
} satisfies Prisma.CommentSelect;

@Injectable()
export class CommentsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly userServiceClient: UserServiceClient,
		private readonly notificationServiceClient: NotificationServiceClient,
	) {}

	async createComment(authenticatedUserId: string, body: CreateCommentInput) {
		const { postId, parentCommentId, content } = body;

		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { id: true, authorId: true, text: true },
		});

		if (!post) {
			throw new AppException({
				code: ExceptionCodes.post_not_found,
				message: "Post not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		if (authenticatedUserId !== post.authorId) {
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

		let parentComment: {
			id: string;
			authorId: string;
			postId: string;
			exists: boolean;
		} | null = null;
		if (parentCommentId) {
			parentComment = await this.prisma.comment.findFirst({
				where: { id: parentCommentId, postId, exists: true },
				select: {
					id: true,
					authorId: true,
					postId: true,
					exists: true,
				},
			});

			if (!parentComment) {
				throw new AppException({
					code: ExceptionCodes.parent_comment_not_found,
					message: "Parent comment not found",
					status: HttpStatus.NOT_FOUND,
				});
			}
		}

		const normalizedContent = content.trim();
		const comment = await this.prisma.$transaction(async (tx) => {
			const createdComment = await tx.comment.create({
				data: {
					postId,
					parentId: parentComment?.id ?? null,
					authorId: authenticatedUserId,
					content: normalizedContent,
				},
				select: { id: true },
			});
			await tx.post.update({
				where: { id: postId, exists: true },
				data: { commentsCount: { increment: 1 } },
			});
			if (parentComment) {
				await tx.comment.update({
					where: { id: parentComment.id, exists: true },
					data: { repliesCount: { increment: 1 } },
				});
			}
			return createdComment;
		});

		const eventType = parentComment
			? NotificationEventTypes.COMMENT_REPLY
			: NotificationEventTypes.POST_COMMENT;
		const groupKey = parentComment
			? NotificationGroupKeyBuilder.buildCommentReply(parentComment.id, postId)
			: NotificationGroupKeyBuilder.buildPostComment(postId);
		await this.notificationServiceClient.createNotification({
			recipientId: parentComment?.authorId ?? post.authorId,
			initiatorId: authenticatedUserId,
			eventType,
			targetId: comment.id,
			groupKey,
		});

		const commentToSend = await this.prisma.comment.findUniqueOrThrow({
			where: { id: comment.id },
			select: commentSelect,
		});

		const { user: author } =
			await this.userServiceClient.fetchActiveUser(authenticatedUserId);

		return {
			message: "Comment created successfully",
			comment: {
				...commentToSend,
				isDeleted: false,
				isLikedByAuthenticatedUser: false,
				author,
			},
		};
	}

	async getCommentById(
		authenticatedUserId: string | undefined,
		postId: string,
		commentId: string,
	) {
		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { authorId: true },
		});
		const comment = await this.prisma.comment.findFirst({
			where: { id: commentId, postId },
			select: commentSelect,
		});

		if (!post || !comment) {
			throw new AppException({
				code: ExceptionCodes.comment_not_found,
				message: "Comment not found",
				status: HttpStatus.NOT_FOUND,
			});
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
				throw new AppException({
					code: ExceptionCodes.comment_not_found,
					message: "Comment not found",
					status: HttpStatus.NOT_FOUND,
				});
			}
		}

		const parentComments: Array<typeof comment> = [];
		const visitedCommentIds = new Set([comment.id]);
		let parentId = comment.parentId;

		while (parentId && !visitedCommentIds.has(parentId)) {
			visitedCommentIds.add(parentId);
			const parentComment = await this.prisma.comment.findFirst({
				where: { id: parentId, postId },
				select: commentSelect,
			});
			if (!parentComment) break;
			parentComments.unshift(parentComment);
			parentId = parentComment.parentId;
		}

		const commentsToPresent = [comment, ...parentComments];
		const authorIds = uniqueValues(
			commentsToPresent.map((currentComment) => currentComment.authorId),
		);
		const [authorsResponse, likedComments] = await Promise.all([
			this.userServiceClient.fetchActiveUsersBatch(authorIds),
			authenticatedUserId
				? this.prisma.commentLike.findMany({
						where: {
							authorId: authenticatedUserId,
							commentId: {
								in: commentsToPresent.map(
									(currentComment) => currentComment.id,
								),
							},
						},
						select: { commentId: true },
					})
				: Promise.resolve([]),
		]);
		const likedCommentIds = new Set(
			likedComments.map((like) => like.commentId),
		);
		const [presentedComment, ...presentedParents] = commentsToPresent.map(
			(currentComment) => {
				const isDeleted = !currentComment.exists;
				return {
					...currentComment,
					content: isDeleted ? "" : currentComment.content,
					isDeleted,
					isLikedByAuthenticatedUser:
						!isDeleted && likedCommentIds.has(currentComment.id),
					author:
						authorsResponse.users.find(
							(author) => author.id === currentComment.authorId,
						) ?? null,
				};
			},
		);

		return {
			comment: presentedComment,
			parentComments: presentedParents,
		};
	}

	async getComments(
		authenticatedUserId: string | undefined,
		query: GetCommentsQuery,
	) {
		const { postId, parentCommentId } = query;
		const page = Number.parseInt(query.page, 10) || 1;
		const limit = Number.parseInt(query.limit, 10) || 20;
		const skip = (page - 1) * limit;

		const post = await this.prisma.post.findFirst({
			where: { id: postId, exists: true },
			select: { authorId: true },
		});
		if (!post) {
			return {
				data: [],
				pagination: { total: 0, page, limit, totalPages: 0 },
			};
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
				return {
					data: [],
					pagination: { total: 0, page, limit, totalPages: 0 },
				};
			}
		}

		const commentsWhere = {
			postId,
			parentId: parentCommentId ? parentCommentId : null,
		};

		const comments = await this.prisma.comment.findMany({
			where: commentsWhere,
			orderBy: { createdAt: "desc" },
			skip,
			take: limit,
			select: commentSelect,
		});
		const total = await this.prisma.comment.count({ where: commentsWhere });
		const authorIds = uniqueValues(comments.map((comment) => comment.authorId));
		const [authorsResponse, likedComments] = await Promise.all([
			this.userServiceClient.fetchActiveUsersBatch(authorIds),
			authenticatedUserId && comments.length > 0
				? this.prisma.commentLike.findMany({
						where: {
							authorId: authenticatedUserId,
							commentId: { in: comments.map((comment) => comment.id) },
						},
						select: { commentId: true },
					})
				: Promise.resolve([]),
		]);
		const likedCommentIds = new Set(
			likedComments.map((like) => like.commentId),
		);
		const enrichedComments = comments.map((comment) => {
			const isDeleted = !comment.exists;
			return {
				...comment,
				content: isDeleted ? "" : comment.content,
				isDeleted,
				isLikedByAuthenticatedUser:
					!isDeleted && likedCommentIds.has(comment.id),
				author:
					authorsResponse.users.find(
						(author) => author.id === comment.authorId,
					) ?? null,
			};
		});

		return {
			data: enrichedComments,
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	async deleteComment(authenticatedUserId: string, id: string) {
		const comment = await this.prisma.comment.update({
			where: { id, authorId: authenticatedUserId, exists: true },
			data: { exists: false },
			select: {
				id: true,
				authorId: true,
				postId: true,
				parentId: true,
				post: { select: { authorId: true } },
				parent: { select: { authorId: true } },
			},
		});

		await this.prisma.post.update({
			where: { id: comment.postId, exists: true },
			data: { commentsCount: { decrement: 1 } },
		});

		const eventType = comment.parentId
			? NotificationEventTypes.COMMENT_REPLY
			: NotificationEventTypes.POST_COMMENT;
		const groupKey = comment.parentId
			? NotificationGroupKeyBuilder.buildCommentReply(
					comment.parentId,
					comment.postId,
				)
			: NotificationGroupKeyBuilder.buildPostComment(comment.postId);
		const recipientId = comment.parentId
			? comment.parent?.authorId
			: comment.post.authorId;

		if (recipientId) {
			await this.notificationServiceClient.removeNotification({
				recipientId,
				initiatorId: comment.authorId,
				eventType,
				targetId: comment.id,
				groupKey,
			});
		}

		return { message: "Comment deleted successfully" };
	}

	async likeComment(authenticatedUserId: string, commentId: string) {
		const comment = await this.prisma.comment.findFirst({
			where: { id: commentId, exists: true, post: { exists: true } },
			select: { id: true, authorId: true, postId: true },
		});

		if (!comment) {
			throw new AppException({
				code: ExceptionCodes.comment_not_found,
				message: "Comment not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const existingLike = await this.prisma.commentLike.findUnique({
			where: {
				commentId_authorId: {
					commentId,
					authorId: authenticatedUserId,
				},
			},
			select: { commentId: true },
		});

		let createdLike = false;
		if (!existingLike) {
			try {
				await this.prisma.$transaction([
					this.prisma.commentLike.create({
						data: {
							commentId,
							authorId: authenticatedUserId,
						},
					}),
					this.prisma.comment.update({
						where: { id: commentId, exists: true },
						data: { likesCount: { increment: 1 } },
					}),
				]);
				createdLike = true;
			} catch (_error) {
				// A concurrent like may have created the unique row first.
			}
		}

		if (createdLike) {
			await this.notificationServiceClient.createNotification({
				recipientId: comment.authorId,
				initiatorId: authenticatedUserId,
				eventType: NotificationEventTypes.COMMENT_LIKE,
				targetId: commentId,
				groupKey: NotificationGroupKeyBuilder.buildCommentLike(
					commentId,
					comment.postId,
				),
			});
		}

		const { likesCount } = await this.prisma.comment.findUniqueOrThrow({
			where: { id: commentId, exists: true },
			select: { likesCount: true },
		});

		return { message: "Comment liked", likesCount };
	}

	async unlikeComment(authenticatedUserId: string, commentId: string) {
		const comment = await this.prisma.comment.findFirst({
			where: { id: commentId, exists: true, post: { exists: true } },
			select: { id: true, authorId: true, postId: true },
		});

		if (!comment) {
			throw new AppException({
				code: ExceptionCodes.comment_not_found,
				message: "Comment not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const deleted = await this.prisma.commentLike.deleteMany({
			where: {
				commentId,
				authorId: authenticatedUserId,
			},
		});

		if (deleted.count > 0) {
			await this.prisma.comment.update({
				where: { id: commentId, exists: true },
				data: {
					likesCount: { decrement: 1 },
				},
			});
			await this.notificationServiceClient.removeNotification({
				eventType: NotificationEventTypes.COMMENT_LIKE,
				recipientId: comment.authorId,
				initiatorId: authenticatedUserId,
				targetId: commentId,
				groupKey: NotificationGroupKeyBuilder.buildCommentLike(
					commentId,
					comment.postId,
				),
			});
		}

		const { likesCount } = await this.prisma.comment.findUniqueOrThrow({
			where: { id: commentId, exists: true },
			select: { likesCount: true },
		});

		return { message: "Comment unliked", likesCount };
	}

	async getCommentLikes(commentId: string) {
		const comment = await this.prisma.comment.findFirst({
			where: { id: commentId, exists: true, post: { exists: true } },
			select: { id: true },
		});
		if (!comment) {
			return { count: 0, likes: [] };
		}

		const likes = await this.prisma.commentLike.findMany({
			where: { commentId },
			orderBy: { createdAt: "desc" },
			select: {
				authorId: true,
				createdAt: true,
			},
		});
		const count = await this.prisma.commentLike.count({ where: { commentId } });

		return {
			count,
			likes: likes.map((like) => ({ id: like.authorId, ...like })),
		};
	}
}
