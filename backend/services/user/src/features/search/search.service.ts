import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";
import type { Prisma } from "@/generated/prisma/client";
import type {
	CreateSearchHistoryInput,
	GetSearchHistoryQuery,
} from "./search.validation-schemas";

@Injectable()
export class SearchService {
	constructor(private readonly prisma: PrismaService) {}

	getSearchSuggestions() {
		return { suggestions: [] as string[] };
	}

	async getSearchHistory(
		authenticatedUserId: string,
		query: GetSearchHistoryQuery,
	) {
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 20, 1),
			50,
		);
		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			Boolean(query.cursorId);
		const cursorCondition: Prisma.SearchHistoryWhereInput | undefined =
			hasValidCursor
				? {
						OR: [
							{ createdAt: { lt: cursorDate } },
							{ createdAt: cursorDate, id: { lt: query.cursorId } },
						],
					}
				: undefined;

		const blocks = await this.prisma.block.findMany({
			where: {
				OR: [
					{ blockerId: authenticatedUserId },
					{ blockedId: authenticatedUserId },
				],
			},
			select: { blockerId: true, blockedId: true },
		});
		const hiddenUserIds = blocks.map((block) =>
			block.blockerId === authenticatedUserId
				? block.blockedId
				: block.blockerId,
		);
		const conditions: Prisma.SearchHistoryWhereInput[] = [
			{
				OR: [{ searchedUserId: null }, { searchedUser: { active: true } }],
			},
		];
		if (hiddenUserIds.length > 0) {
			conditions.push({
				OR: [
					{ searchedUserId: null },
					{ searchedUserId: { notIn: hiddenUserIds } },
				],
			});
		}
		if (cursorCondition) conditions.push(cursorCondition);

		const results = await this.prisma.searchHistory.findMany({
			where: {
				searcherId: authenticatedUserId,
				AND: conditions,
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: {
				id: true,
				text: true,
				searchedUserId: true,
				createdAt: true,
				searchedUser: {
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
					},
				},
			},
		});

		const hasNextPage = results.length > limit;
		const items = hasNextPage ? results.slice(0, limit) : results;
		const lastItem = items.at(-1);
		const searchedUserIds = items.flatMap((item) =>
			item.searchedUserId ? [item.searchedUserId] : [],
		);
		const followedUserIds =
			searchedUserIds.length > 0
				? new Set(
						(
							await this.prisma.follow.findMany({
								where: {
									followerId: authenticatedUserId,
									followingId: { in: searchedUserIds },
								},
								select: { followingId: true },
							})
						).map((follow) => follow.followingId),
					)
				: new Set<string>();

		return {
			history: items.map((item) => ({
				...item,
				createdAt: item.createdAt.toISOString(),
				searchedUser: item.searchedUser
					? {
							id: item.searchedUser.id,
							username: item.searchedUser.username,
							fullName: item.searchedUser.fullName,
							lowQualityProfilePictureFile:
								item.searchedUser.lowQualityProfilePictureFile,
							bestQualityProfilePictureFile:
								item.searchedUser.bestQualityProfilePictureFile,
							isFollowedByAuthenticatedUser: followedUserIds.has(
								item.searchedUser.id,
							),
						}
					: null,
			})),
			pagination: {
				nextCursor:
					hasNextPage && lastItem
						? {
								id: lastItem.id,
								createdAt: lastItem.createdAt.toISOString(),
							}
						: null,
				hasNextPage,
				limit,
			},
		};
	}

	async createSearchHistory(
		authenticatedUserId: string,
		body: CreateSearchHistoryInput,
	) {
		const text = body.text?.trim() || undefined;
		const searchedUserId = body.searchedUserId;
		if (Boolean(text) === Boolean(searchedUserId)) {
			throw new AppException({
				message: "Provide exactly one of text or searchedUserId",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const searchedUser = searchedUserId
			? await this.prisma.user.findFirst({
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
							where: { followerId: authenticatedUserId },
							select: { followerId: true },
							take: 1,
						},
					},
				})
			: null;
		if (searchedUserId && !searchedUser) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const historyItem = await this.prisma.$transaction(async (transaction) => {
			await transaction.searchHistory.deleteMany({
				where: {
					searcherId: authenticatedUserId,
					...(text
						? { text: { equals: text, mode: "insensitive" } }
						: { searchedUserId }),
				},
			});

			return transaction.searchHistory.create({
				data: {
					searcherId: authenticatedUserId,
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

		return { ...historyItem, searchedUser: presentedSearchedUser };
	}

	async deleteSearchHistoryItem(
		authenticatedUserId: string,
		historyId: string,
	) {
		const result = await this.prisma.searchHistory.deleteMany({
			where: { id: historyId, searcherId: authenticatedUserId },
		});

		return {
			message:
				result.count > 0
					? "Search history item deleted successfully"
					: "Search history item not found",
		};
	}

	async clearSearchHistory(authenticatedUserId: string) {
		await this.prisma.searchHistory.deleteMany({
			where: { searcherId: authenticatedUserId },
		});

		return { message: "Search history cleared successfully" };
	}
}
