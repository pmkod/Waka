import { Elysia } from "elysia";
import { z } from "zod";
import type { RouteSpecs } from "@/core/types/route-specs";
import { getBlockRelationships } from "../services/get-block-relationships.service";

const CheckBlockRelationshipsRequestBody = z.object({
	userId: z.string().min(1),
	otherUserIds: z.array(z.string().min(1)).min(1),
});

const checkBlockRelationshipsRouteSpecs = {
	detail: { hide: true },
	body: CheckBlockRelationshipsRequestBody,
} satisfies RouteSpecs;

const checkBlockRelationshipsRoute = new Elysia().post(
	"/internal/user/check-block-relationships",
	async ({ body }) => {
		const { userId, otherUserIds } = body;
		const uniqueOtherUserIds = Array.from(
			new Set(otherUserIds.filter((otherUserId) => otherUserId !== userId)),
		);
		const relationships = await getBlockRelationships(
			userId,
			uniqueOtherUserIds,
		);

		return {
			blockedUserIds: Array.from(relationships.blockedByAuthenticatedUserIds),
			blockedByUserIds: Array.from(
				relationships.hasBlockedAuthenticatedUserIds,
			),
		};
	},
	checkBlockRelationshipsRouteSpecs,
);

export { checkBlockRelationshipsRoute };
