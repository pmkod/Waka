import { Elysia } from "elysia";
import { z } from "zod";
import { HttpStatus } from "@/core/constants/http-status";
import { prisma } from "@/core/databases";
import { Exception } from "@/core/exceptions/exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import type { RouteSpecs } from "@/core/types/route-specs";
import { requireUserAuthentication } from "@/features/authentication/middlewares/require-user-authentication.middleware";
import { SearchRoutesTag } from "../search.constants";

const CreateSearchHistoryBody = z.object({
	text: z.string().trim().max(255).optional(),
	searchedUserId: z.string().optional(),
});

const createSearchHistoryRouteSpecs = {
	detail: {
		summary: "Add an item to the authenticated user's search history",
		tags: [SearchRoutesTag],
	},
	body: CreateSearchHistoryBody,
} satisfies RouteSpecs;

const createSearchHistoryRoute = new Elysia()
	.use(requireUserAuthentication)
	.post(
		"/user/create-search-history",
		async ({ authenticatedUser, body, set }) => {
			const text = body.text?.trim() || undefined;
			const searchedUserId = body.searchedUserId;
			if (Boolean(text) === Boolean(searchedUserId)) {
				throw new Exception({
					message: "Provide exactly one of text or searchedUserId",
					status: HttpStatus.BAD_REQUEST.code,
				});
			}

			const searchedUser = searchedUserId
				? await prisma.user.findFirst({
						where: { id: searchedUserId, active: true },
						select: {
							id: true,
							username: true,
							fullName: true,
							lowQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
							bestQualityProfilePictureFile: {
								select: { id: true, filename: true },
							},
							followers: {
								where: { followerId: authenticatedUser.id },
								select: { followerId: true },
								take: 1,
							},
						},
					})
				: null;
			if (searchedUserId && !searchedUser) {
				throw new Exception({
					code: ExceptionCodes.user_not_found,
					message: "User not found",
					status: HttpStatus.NOT_FOUND.code,
				});
			}

			const historyItem = await prisma.$transaction(async (transaction) => {
				await transaction.searchHistory.deleteMany({
					where: {
						searcherId: authenticatedUser.id,
						...(text
							? { text: { equals: text, mode: "insensitive" } }
							: { searchedUserId }),
					},
				});

				return transaction.searchHistory.create({
					data: {
						searcherId: authenticatedUser.id,
						...(text ? { text } : { searchedUserId }),
					},
					select: {
						id: true,
						text: true,
						searchedUserId: true,
						createdAt: true,
					},
				});
			});

			const presentedSearchedUser = searchedUser
				? {
						id: searchedUser.id,
						username: searchedUser.username,
						fullName: searchedUser.fullName,
						lowQualityProfilePictureFile:
							searchedUser.lowQualityProfilePictureFile,
						bestQualityProfilePictureFile:
							searchedUser.bestQualityProfilePictureFile,
						isFollowedByAuthenticatedUser: searchedUser.followers.length > 0,
					}
				: null;

			set.status = HttpStatus.CREATED.code;
			return { ...historyItem, searchedUser: presentedSearchedUser };
		},
		createSearchHistoryRouteSpecs,
	);

export { createSearchHistoryRoute };
