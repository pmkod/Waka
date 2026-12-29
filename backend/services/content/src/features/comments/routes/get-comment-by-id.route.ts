import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { uniqueValues } from "@/core/functions/collection.functions";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { CommentsRoutesTag } from "../comments.constants";

const GetCommentByIdRequestParams = z.object({
	postId: z.string(),
	commentId: z.string(),
});

const getCommentByIdRouteSpecs = {
	detail: {
		summary: "Get a comment and its parent thread",
		tags: [CommentsRoutesTag],
	},
	params: GetCommentByIdRequestParams,
} satisfies RouteSpecs;

const getCommentByIdRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/content/get-comment-by-id/:postId/:commentId",
		async ({ authenticatedUser, params }) => {
			const { postId, commentId } = params;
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

			const post = await prisma.post.findFirst({
				where: { id: postId, exists: true },
				select: { authorId: true },
			});
			const comment = await prisma.comment.findFirst({
				where: { id: commentId, postId },
				select: commentSelect,
			});

			if (!post || !comment) {
				throw new Exception({
					code: ExceptionCodes.comment_not_found,
					message: "Comment not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const authenticatedUserId = authenticatedUser?.id;
			if (authenticatedUserId && authenticatedUserId !== post.authorId) {
				const relationships = await userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					[post.authorId],
				);
				if (
					relationships.blockedUserIds.includes(post.authorId) ||
					relationships.blockedByUserIds.includes(post.authorId)
				) {
					throw new Exception({
						code: ExceptionCodes.comment_not_found,
						message: "Comment not found",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
			}

			const parentComments: Array<typeof comment> = [];
			const visitedCommentIds = new Set([comment.id]);
			let parentId = comment.parentId;

			while (parentId && !visitedCommentIds.has(parentId)) {
				visitedCommentIds.add(parentId);
				const parentComment = await prisma.comment.findFirst({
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
				userServiceClient.fetchActiveUsersBatch(authorIds),
				authenticatedUserId
					? prisma.commentLike.findMany({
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
		},
		getCommentByIdRouteSpecs,
	);

export { getCommentByIdRoute };
