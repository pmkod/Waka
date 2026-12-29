import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { userServiceClient } from "@/core/service-clients/user-service.client";
import type { RouteSpecs } from "@/core/types/route-specs";
import { setAuthenticatedUser } from "@/features/authentication/middlewares/set-authenticated-user.middleware";
import { PostsRoutesTag } from "../posts.constants";
import {
	hydratePostMediaFiles,
	postMediaWithFileIdsSelect,
} from "../services/post-media-files.service";

const GetPostByIdRequestParams = z.object({
	id: z.string(),
});

const getPostByIdRouteSpecs = {
	detail: {
		summary: "Get single post by ID",
		tags: [PostsRoutesTag],
	},
	params: GetPostByIdRequestParams,
} satisfies RouteSpecs;

const getPostByIdRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/content/get-post-by-id/:id",
		async ({ authenticatedUser, params }) => {
			const { id } = params;

			const post = await prisma.post.findFirst({
				where: { id, exists: true },
				select: {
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
				},
			});

			if (!post) {
				throw new Exception({
					code: ExceptionCodes.post_not_found,
					message: "Post not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}
			const [hydratedPost] = await hydratePostMediaFiles([post]);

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
						code: ExceptionCodes.post_not_found,
						message: "Post not found",
						status: HttpStatus.NOT_FOUND.code,
					});
				}
			}
			const like = authenticatedUserId
				? await prisma.postLike.findUnique({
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
				? await prisma.bookmark.findUnique({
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
			const { user: author } = await userServiceClient.fetchActiveUser(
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
		},
		getPostByIdRouteSpecs,
	);

export { getPostByIdRoute };
