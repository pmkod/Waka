import { Elysia } from "elysia";
import { z } from "zod";
import { prisma } from "@/core/databases";
import type { RouteSpecs } from "@/core/types/route-specs";
import { CommentsRoutesTag } from "../comments.constants";

const GetCommentLikesRequestParams = z.object({
	commentId: z.string(),
});

const getCommentLikesRouteSpecs = {
	detail: {
		summary: "Get likes for a comment",
		tags: [CommentsRoutesTag],
	},
	params: GetCommentLikesRequestParams,
} satisfies RouteSpecs;

const getCommentLikesRoute = new Elysia().get(
	"/content/get-comment-likes/:commentId",
	async ({ params }) => {
		const { commentId } = params;
		const comment = await prisma.comment.findFirst({
			where: { id: commentId, exists: true, post: { exists: true } },
			select: { id: true },
		});
		if (!comment) {
			return { count: 0, likes: [] };
		}

		const likes = await prisma.commentLike.findMany({
			where: { commentId },
			orderBy: { createdAt: "desc" },
			select: {
				authorId: true,
				createdAt: true,
			},
		});
		const count = await prisma.commentLike.count({ where: { commentId } });

		return {
			count,
			likes: likes.map((like) => ({ id: like.authorId, ...like })),
		};
	},
	getCommentLikesRouteSpecs,
);

export { getCommentLikesRoute };
