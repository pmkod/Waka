import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";
import {
	NotificationEventTypes,
	NotificationGroupKeyBuilder,
	NotificationServiceClient,
} from "@/core/service-clients/notification-service.client";
import { MailService } from "@/core/services/mail.service";
import { StorageService } from "@/core/services/storage.service";
import { removeDuplicateStrings } from "@/core/utils/array.utils";
import { UserVerificationGoals } from "@/features/authentication/authentication.constants";
import {
	comparePasswordToHash,
	generateUserVerificationCode,
	generateUserVerificationToken,
	hashPassword,
	hashUserVerificationCode,
	isUserVerificationExpired,
} from "@/features/authentication/authentication.functions";
import { UserVerificationService } from "@/features/authentication/user-verification.service";
import type { Prisma } from "@/generated/prisma/client";
import { BlockRelationshipsService } from "./services/block-relationships.service";
import { ProfileMediaCompressionService } from "./services/profile-media-compression.service";
import {
	type ChangePasswordInput,
	type CheckBlockRelationshipsInput,
	type CompleteEmailChangeInput,
	CoverPictureFileSchema,
	type CursorPaginationStringLimitQuery,
	type FollowSuggestionsQuery,
	type GetActiveUsersBatchInput,
	ProfilePictureFileSchema,
	type RequestEmailChangeInput,
	type SearchUsersQuery,
	type UpdatePostCountInput,
	type UpdateProfileBody,
	type UpdateUnseenNotificationsCountInput,
	type UserConnectionsQuery,
} from "./user.validation-schemas";

const getFileExtension = (mimeType: string, originalname: string) => {
	if (mimeType === "image/webp") return "webp";
	return originalname.split(".").pop()?.toLowerCase() || "bin";
};

@Injectable()
export class UserService {
	private readonly logger = new Logger(UserService.name);

	constructor(
		private readonly prisma: PrismaService,
		private readonly mailService: MailService,
		private readonly storageService: StorageService,
		private readonly notificationServiceClient: NotificationServiceClient,
		private readonly userVerificationService: UserVerificationService,
		private readonly blockRelationshipsService: BlockRelationshipsService,
		private readonly profileMediaCompressionService: ProfileMediaCompressionService,
	) {}

	private async removeStoredFiles(
		fileNames: Array<string | null | undefined>,
	) {
		const uniqueFileNames = Array.from(
			new Set(
				fileNames.filter((fileName): fileName is string => Boolean(fileName)),
			),
		);
		for (const fileName of uniqueFileNames) {
			try {
				await this.storageService.deleteFile({ fileName });
			} catch (error) {
				this.logger.warn(
					`Failed to remove previous profile image: ${String(error)}`,
				);
			}
		}
	}

	private async getPublicUserProfile(
		where: Prisma.UserWhereInput,
		authenticatedUserId?: string,
	) {
		const user = await this.prisma.user.findFirst({
			where: { ...where, active: true },
			select: {
				id: true,
				username: true,
				fullName: true,
				bio: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				lowQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
				postCount: true,
				followersCount: true,
				followingCount: true,
				createdAt: true,
			},
		});

		if (!user) return null;

		const isOwnProfile = authenticatedUserId === user.id;
		const [follow, blockRelationships] = await Promise.all([
			authenticatedUserId && !isOwnProfile
				? this.prisma.follow.findUnique({
						where: {
							followerId_followingId: {
								followerId: authenticatedUserId,
								followingId: user.id,
							},
						},
						select: { followerId: true },
					})
				: null,
			this.blockRelationshipsService.getBlockRelationships(
				authenticatedUserId,
				[user.id],
			),
		]);
		const isBlockedByAuthenticatedUser =
			blockRelationships.blockedByAuthenticatedUserIds.has(user.id);
		const hasBlockedAuthenticatedInUser =
			blockRelationships.hasBlockedAuthenticatedUserIds.has(user.id);
		const visibleUser = hasBlockedAuthenticatedInUser
			? {
					...user,
					bio: null,
					createdAt: null,
				}
			: user;

		return {
			...visibleUser,
			isFollowedByAuthenticatedUser:
				!isBlockedByAuthenticatedUser &&
				!hasBlockedAuthenticatedInUser &&
				Boolean(follow),
			isBlockedByAuthenticatedUser,
			hasBlockedAuthenticatedInUser,
		};
	}

	async getMe(authenticatedUserId: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: authenticatedUserId },
			select: {
				id: true,
				email: true,
				username: true,
				fullName: true,
				unseenNotificationsCount: true,
				createdAt: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
			},
		});

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		return { user };
	}

	async getUserById(
		userId: string,
		authenticatedUserId: string | undefined,
	) {
		const user = await this.getPublicUserProfile(
			{ id: userId },
			authenticatedUserId,
		);

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		return user;
	}

	async getUserByUsername(
		username: string,
		authenticatedUserId: string | undefined,
	) {
		const user = await this.getPublicUserProfile(
			{ username },
			authenticatedUserId,
		);

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		return { user };
	}

	async getBlockedUsers(
		authenticatedUserId: string,
		query: CursorPaginationStringLimitQuery,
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
			query.cursorId;
		const cursorCondition: Prisma.BlockWhereInput | undefined = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, blockedId: { lt: query.cursorId } },
					],
				}
			: undefined;

		const blocks = await this.prisma.block.findMany({
			where: {
				blockerId: authenticatedUserId,
				blocked: { active: true },
				...cursorCondition,
			},
			orderBy: [{ createdAt: "desc" }, { blockedId: "desc" }],
			take: limit + 1,
			select: {
				blockedId: true,
				createdAt: true,
				blocked: {
					select: {
						id: true,
						username: true,
						fullName: true,
						bio: true,
						lowQualityProfilePictureFile: {
							select: { id: true, filename: true },
						},
						bestQualityProfilePictureFile: {
							select: { id: true, filename: true },
						},
						lowQualityCoverPictureFile: {
							select: { id: true, filename: true },
						},
						bestQualityCoverPictureFile: {
							select: { id: true, filename: true },
						},
						followersCount: true,
						followingCount: true,
						createdAt: true,
					},
				},
			},
		});

		const hasNextPage = blocks.length > limit;
		const items = hasNextPage ? blocks.slice(0, limit) : blocks;
		const lastItem = items.at(-1);
		const users = items.map((item) => item.blocked);

		return {
			users: users.map((user) => ({
				...user,
				isFollowedByAuthenticatedUser: false,
				isBlockedByAuthenticatedUser: true,
			})),
			pagination: {
				nextCursor:
					hasNextPage && lastItem
						? {
								id: lastItem.blockedId,
								createdAt: lastItem.createdAt.toISOString(),
							}
						: null,
				hasNextPage,
				limit,
			},
		};
	}

	async getFollowSuggestions(
		authenticatedUserId: string,
		query: FollowSuggestionsQuery,
	) {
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
			Boolean(query.cursorId);
		const cursorCondition: Prisma.UserWhereInput | undefined = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				}
			: undefined;

		const following = await this.prisma.follow.findMany({
			where: { followerId: authenticatedUserId },
			select: { followingId: true },
		});
		const followingIds = following.map((f) => f.followingId);
		const blocks = await this.prisma.block.findMany({
			where: {
				OR: [
					{ blockerId: authenticatedUserId },
					{ blockedId: authenticatedUserId },
				],
			},
			select: { blockerId: true, blockedId: true },
		});
		const blockRelationshipIds = blocks.map((block) =>
			block.blockerId === authenticatedUserId
				? block.blockedId
				: block.blockerId,
		);

		const excludedIds = [
			authenticatedUserId,
			...followingIds,
			...blockRelationshipIds,
		];

		const candidates = await this.prisma.user.findMany({
			where: {
				id: { notIn: excludedIds },
				active: true,
				...cursorCondition,
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: {
				id: true,
				username: true,
				fullName: true,
				createdAt: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
			},
		});

		const hasNextPage = candidates.length > limit;
		const usersToSend = hasNextPage ? candidates.slice(0, limit) : candidates;
		const lastUser = usersToSend.at(-1);

		const users = usersToSend.map(({ createdAt: _createdAt, ...user }) => ({
			...user,
			isFollowedByAuthenticatedUser: false,
		}));

		return {
			users,
			pagination: {
				nextCursor:
					hasNextPage && lastUser
						? {
								id: lastUser.id,
								createdAt: lastUser.createdAt.toISOString(),
							}
						: null,
				hasNextPage,
				limit,
			},
		};
	}

	async searchUsers(
		authenticatedUserId: string | undefined,
		query: SearchUsersQuery,
	) {
		const search = query.q.replace(/^@/, "").trim();
		const limit = Math.min(
			Math.max(Number.parseInt(query.limit, 10) || 5, 1),
			50,
		);
		if (!search) {
			return {
				users: [],
				pagination: { nextCursor: null, hasNextPage: false, limit },
			};
		}

		const blocks = authenticatedUserId
			? await this.prisma.block.findMany({
					where: {
						OR: [
							{ blockerId: authenticatedUserId },
							{ blockedId: authenticatedUserId },
						],
					},
					select: { blockerId: true, blockedId: true },
				})
			: [];
		const hiddenUserIds = [
			...(authenticatedUserId ? [authenticatedUserId] : []),
			...blocks.map((block) =>
				block.blockerId === authenticatedUserId
					? block.blockedId
					: block.blockerId,
			),
		];

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			Boolean(query.cursorId);
		const cursorCondition: Prisma.UserWhereInput | undefined = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{ createdAt: cursorDate, id: { lt: query.cursorId } },
					],
				}
			: undefined;

		const candidates = await this.prisma.user.findMany({
			where: {
				active: true,
				...(hiddenUserIds.length > 0 ? { id: { notIn: hiddenUserIds } } : {}),
				AND: [
					{
						OR: [
							{ username: { contains: search, mode: "insensitive" } },
							{ fullName: { contains: search, mode: "insensitive" } },
						],
					},
					...(cursorCondition ? [cursorCondition] : []),
				],
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
			select: {
				id: true,
				username: true,
				fullName: true,
				createdAt: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
			},
		});

		const hasNextPage = candidates.length > limit;
		const items = hasNextPage ? candidates.slice(0, limit) : candidates;
		const lastItem = items.at(-1);
		const followedUserIds =
			authenticatedUserId && items.length > 0
				? new Set(
						(
							await this.prisma.follow.findMany({
								where: {
									followerId: authenticatedUserId,
									followingId: { in: items.map((user) => user.id) },
								},
								select: { followingId: true },
							})
						).map((follow) => follow.followingId),
					)
				: new Set<string>();

		return {
			users: items.map(({ createdAt: _createdAt, ...user }) => ({
				...user,
				isFollowedByAuthenticatedUser: followedUserIds.has(user.id),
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

	async getUserFollowers(
		userId: string,
		authenticatedUserId: string | undefined,
		query: UserConnectionsQuery,
	) {
		const limit = query.limit;

		const userExists = await this.prisma.user.findFirst({
			where: { id: userId, active: true },
			select: { id: true },
		});

		if (!userExists) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const cursorCondition: Prisma.FollowWhereInput | undefined = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{
							createdAt: cursorDate,
							followerId: { lt: query.cursorId },
						},
					],
				}
			: undefined;

		const connections = await this.prisma.follow.findMany({
			where: {
				followingId: userId,
				...cursorCondition,
			},
			orderBy: [{ createdAt: "desc" }, { followerId: "desc" }],
			take: limit + 1,
			select: {
				followerId: true,
				createdAt: true,
				follower: {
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
						createdAt: true,
					},
				},
			},
		});

		const hasNextPage = connections.length > limit;
		const items = hasNextPage ? connections.slice(0, limit) : connections;
		const lastItem = items.at(-1);
		const listedUserIds = items.map((connection) => connection.follower.id);
		const users = items.map((connection) => connection.follower);

		const idsOfUsersAuthenticatedUserFollow: string[] = [];
		if (authenticatedUserId && listedUserIds.length > 0) {
			const follows = await this.prisma.follow.findMany({
				where: {
					followerId: authenticatedUserId,
					followingId: { in: listedUserIds },
				},
				select: { followingId: true },
			});
			idsOfUsersAuthenticatedUserFollow.push(
				...follows.map((follow) => follow.followingId),
			);
		}

		const usersToSend = users.map((user) => ({
			...user,
			isFollowedByAuthenticatedUser:
				idsOfUsersAuthenticatedUserFollow.length > 0
					? idsOfUsersAuthenticatedUserFollow.includes(user.id)
					: false,
		}));

		return {
			users: usersToSend,
			pagination: {
				nextCursor:
					hasNextPage && lastItem
						? {
								id: lastItem.followerId,
								createdAt: lastItem.createdAt.toISOString(),
							}
						: null,
				hasNextPage,
				limit,
			},
		};
	}

	async getUserFollowing(
		userId: string,
		authenticatedUserId: string | undefined,
		query: UserConnectionsQuery,
	) {
		const limit = query.limit;

		const userExists = await this.prisma.user.findFirst({
			where: { id: userId, active: true },
			select: { id: true },
		});

		if (!userExists) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const cursorDate = query.cursorCreatedAt
			? new Date(query.cursorCreatedAt)
			: null;
		const hasValidCursor =
			cursorDate !== null &&
			!Number.isNaN(cursorDate.getTime()) &&
			query.cursorId;
		const cursorCondition: Prisma.FollowWhereInput | undefined = hasValidCursor
			? {
					OR: [
						{ createdAt: { lt: cursorDate } },
						{
							createdAt: cursorDate,
							followingId: { lt: query.cursorId },
						},
					],
				}
			: undefined;

		const connections = await this.prisma.follow.findMany({
			where: {
				followerId: userId,
				...cursorCondition,
			},
			orderBy: [{ createdAt: "desc" }, { followingId: "desc" }],
			take: limit + 1,
			select: {
				followingId: true,
				createdAt: true,
				following: {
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
						createdAt: true,
					},
				},
			},
		});

		const hasNextPage = connections.length > limit;
		const items = hasNextPage ? connections.slice(0, limit) : connections;
		const lastItem = items.at(-1);
		const listedUserIds = items.map((connection) => connection.following.id);
		const users = items.map((connection) => connection.following);

		const idsOfUsersAuthenticatedUserFollow: string[] = [];
		if (authenticatedUserId && listedUserIds.length > 0) {
			const follows = await this.prisma.follow.findMany({
				where: {
					followerId: authenticatedUserId,
					followingId: { in: listedUserIds },
				},
				select: { followingId: true },
			});
			idsOfUsersAuthenticatedUserFollow.push(
				...follows.map((follow) => follow.followingId),
			);
		}

		const usersToSend = users.map((user) => ({
			...user,
			isFollowedByAuthenticatedUser:
				idsOfUsersAuthenticatedUserFollow.length > 0
					? idsOfUsersAuthenticatedUserFollow.includes(user.id)
					: false,
		}));

		return {
			users: usersToSend,
			pagination: {
				nextCursor:
					hasNextPage && lastItem
						? {
								id: lastItem.followingId,
								createdAt: lastItem.createdAt.toISOString(),
							}
						: null,
				hasNextPage,
				limit,
			},
		};
	}

	async updateProfile(
		authenticatedUserId: string,
		body: UpdateProfileBody,
		files?: {
			profilePicture?: Express.Multer.File[];
			coverPicture?: Express.Multer.File[];
		},
	) {
		const rawProfilePicture = files?.profilePicture?.[0];
		const rawCoverPicture = files?.coverPicture?.[0];

		let profilePicture:
			| {
					originalname: string;
					mimetype: string;
					size: number;
					buffer: Buffer;
			  }
			| undefined;
		if (rawProfilePicture) {
			const parsed = ProfilePictureFileSchema.safeParse(rawProfilePicture);
			if (!parsed.success) {
				throw new AppException({
					code: ExceptionCodes.validation_error,
					message: parsed.error.issues.map((i) => i.message).join("; "),
					status: HttpStatus.BAD_REQUEST,
				});
			}
			profilePicture = parsed.data;
		}

		let coverPicture:
			| {
					originalname: string;
					mimetype: string;
					size: number;
					buffer: Buffer;
			  }
			| undefined;
		if (rawCoverPicture) {
			const parsed = CoverPictureFileSchema.safeParse(rawCoverPicture);
			if (!parsed.success) {
				throw new AppException({
					code: ExceptionCodes.validation_error,
					message: parsed.error.issues.map((i) => i.message).join("; "),
					status: HttpStatus.BAD_REQUEST,
				});
			}
			coverPicture = parsed.data;
		}

		const {
			username,
			fullName,
			bio,
			removeProfilePicture,
			removeCoverPicture,
		} = body;
		const normalizedUsername = username.trim();
		const shouldRemoveProfilePicture = removeProfilePicture === "true";
		const shouldRemoveCoverPicture = removeCoverPicture === "true";

		const existingUsernameUser = await this.prisma.user.findFirst({
			where: {
				username: normalizedUsername,
				NOT: { id: authenticatedUserId },
			},
			select: { id: true },
		});
		const previousUser = await this.prisma.user.findUniqueOrThrow({
			where: { id: authenticatedUserId },
			select: {
				id: true,
				lowQualityProfilePictureFileId: true,
				bestQualityProfilePictureFileId: true,
				lowQualityCoverPictureFileId: true,
				bestQualityCoverPictureFileId: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				lowQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
			},
		});

		if (existingUsernameUser) {
			throw new AppException({
				code: ExceptionCodes.username_already_exists,
				message: "This username is already taken",
				status: HttpStatus.CONFLICT,
			});
		}

		const timestamp = Date.now();
		let profilePictureFiles: {
			lowQualityFile: { id: string; filename: string };
			bestQualityFile: { id: string; filename: string };
		} | null = null;
		let coverPictureFiles: {
			lowQualityFile: { id: string; filename: string };
			bestQualityFile: { id: string; filename: string };
		} | null = null;

		if (profilePicture) {
			const lowQualityProfilePictureFile =
				await this.profileMediaCompressionService.compressProfileMediaFile({
					buffer: profilePicture.buffer,
					mimeType: profilePicture.mimetype,
					quality: 40,
				});
			const bestQualityProfilePictureFile =
				await this.profileMediaCompressionService.compressProfileMediaFile({
					buffer: profilePicture.buffer,
					mimeType: profilePicture.mimetype,
					quality: 90,
				});
			const lowQualityProfilePictureFileName = `profile_${authenticatedUserId}_low_${timestamp}.${getFileExtension(lowQualityProfilePictureFile.mimeType, profilePicture.originalname)}`;
			const bestQualityProfilePictureFileName = `profile_${authenticatedUserId}_best_${timestamp}.${getFileExtension(bestQualityProfilePictureFile.mimeType, profilePicture.originalname)}`;

			await this.storageService.setFile({
				file: lowQualityProfilePictureFile.buffer,
				filename: lowQualityProfilePictureFileName,
			});
			await this.storageService.setFile({
				file: bestQualityProfilePictureFile.buffer,
				filename: bestQualityProfilePictureFileName,
			});
			const lowQualityFile = await this.prisma.file.create({
				data: {
					filename: lowQualityProfilePictureFileName,
					mimeType: lowQualityProfilePictureFile.mimeType,
				},
				select: { id: true, filename: true },
			});
			const bestQualityFile = await this.prisma.file.create({
				data: {
					filename: bestQualityProfilePictureFileName,
					mimeType: bestQualityProfilePictureFile.mimeType,
				},
				select: { id: true, filename: true },
			});

			profilePictureFiles = {
				lowQualityFile,
				bestQualityFile,
			};
		}

		if (coverPicture) {
			const lowQualityCoverPictureFile =
				await this.profileMediaCompressionService.compressProfileMediaFile({
					buffer: coverPicture.buffer,
					mimeType: coverPicture.mimetype,
					quality: 40,
				});
			const bestQualityCoverPictureFile =
				await this.profileMediaCompressionService.compressProfileMediaFile({
					buffer: coverPicture.buffer,
					mimeType: coverPicture.mimetype,
					quality: 90,
				});
			const lowQualityCoverPictureFileName = `cover_${authenticatedUserId}_low_${timestamp}.${getFileExtension(lowQualityCoverPictureFile.mimeType, coverPicture.originalname)}`;
			const bestQualityCoverPictureFileName = `cover_${authenticatedUserId}_best_${timestamp}.${getFileExtension(bestQualityCoverPictureFile.mimeType, coverPicture.originalname)}`;

			await this.storageService.setFile({
				file: lowQualityCoverPictureFile.buffer,
				filename: lowQualityCoverPictureFileName,
			});
			await this.storageService.setFile({
				file: bestQualityCoverPictureFile.buffer,
				filename: bestQualityCoverPictureFileName,
			});
			const lowQualityFile = await this.prisma.file.create({
				data: {
					filename: lowQualityCoverPictureFileName,
					mimeType: lowQualityCoverPictureFile.mimeType,
				},
				select: { id: true, filename: true },
			});
			const bestQualityFile = await this.prisma.file.create({
				data: {
					filename: bestQualityCoverPictureFileName,
					mimeType: bestQualityCoverPictureFile.mimeType,
				},
				select: { id: true, filename: true },
			});

			coverPictureFiles = {
				lowQualityFile,
				bestQualityFile,
			};
		}

		const updatedUser = await this.prisma.user.update({
			where: { id: authenticatedUserId },
			data: {
				username: normalizedUsername,
				fullName: fullName.trim(),
				bio: bio?.trim() || null,
				...(profilePictureFiles
					? {
							lowQualityProfilePictureFileId:
								profilePictureFiles.lowQualityFile.id,
							bestQualityProfilePictureFileId:
								profilePictureFiles.bestQualityFile.id,
						}
					: shouldRemoveProfilePicture
						? {
								lowQualityProfilePictureFileId: null,
								bestQualityProfilePictureFileId: null,
							}
						: {}),
				...(coverPictureFiles
					? {
							lowQualityCoverPictureFileId: coverPictureFiles.lowQualityFile.id,
							bestQualityCoverPictureFileId:
								coverPictureFiles.bestQualityFile.id,
						}
					: shouldRemoveCoverPicture
						? {
								lowQualityCoverPictureFileId: null,
								bestQualityCoverPictureFileId: null,
							}
						: {}),
			},
			select: {
				id: true,
				email: true,
				username: true,
				fullName: true,
				bio: true,
				lowQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { id: true, filename: true },
				},
				lowQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
				bestQualityCoverPictureFile: {
					select: { id: true, filename: true },
				},
				postCount: true,
				followersCount: true,
				followingCount: true,
				createdAt: true,
				updatedAt: true,
			},
		});

		const previousFileNames = [
			profilePictureFiles || shouldRemoveProfilePicture
				? previousUser.lowQualityProfilePictureFile?.filename
				: null,
			profilePictureFiles || shouldRemoveProfilePicture
				? previousUser.bestQualityProfilePictureFile?.filename
				: null,
			coverPictureFiles || shouldRemoveCoverPicture
				? previousUser.lowQualityCoverPictureFile?.filename
				: null,
			coverPictureFiles || shouldRemoveCoverPicture
				? previousUser.bestQualityCoverPictureFile?.filename
				: null,
		];
		await this.removeStoredFiles(previousFileNames);

		const previousFileIds = [
			profilePictureFiles || shouldRemoveProfilePicture
				? previousUser.lowQualityProfilePictureFileId
				: null,
			profilePictureFiles || shouldRemoveProfilePicture
				? previousUser.bestQualityProfilePictureFileId
				: null,
			coverPictureFiles || shouldRemoveCoverPicture
				? previousUser.lowQualityCoverPictureFileId
				: null,
			coverPictureFiles || shouldRemoveCoverPicture
				? previousUser.bestQualityCoverPictureFileId
				: null,
		].filter((id): id is string => Boolean(id));
		if (previousFileIds.length > 0) {
			await this.prisma.file.deleteMany({
				where: { id: { in: previousFileIds } },
			});
		}

		return { user: updatedUser };
	}

	async changePassword(
		authenticatedUserId: string,
		{ currentPassword, newPassword }: ChangePasswordInput,
	) {
		const user = await this.prisma.user.findUnique({
			where: { id: authenticatedUserId, active: true },
			select: { password: true },
		});

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const isCurrentPasswordValid = await comparePasswordToHash({
			password: currentPassword,
			hash: user.password,
		});
		if (!isCurrentPasswordValid) {
			throw new AppException({
				code: ExceptionCodes.current_password_incorrect,
				message: "Current password is incorrect",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const passwordHash = await hashPassword(newPassword);
		await this.prisma.user.update({
			where: { id: authenticatedUserId },
			data: { password: passwordHash },
		});

		return { message: "Password updated successfully" };
	}

	async requestEmailChange(
		authenticatedUserId: string,
		body: RequestEmailChangeInput,
	) {
		const newEmail = body.newEmail.toLowerCase();
		const user = await this.prisma.user.findUnique({
			where: { id: authenticatedUserId, active: true },
			select: { email: true },
		});

		if (!user) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		if (user.email.toLowerCase() === newEmail) {
			throw new AppException({
				code: ExceptionCodes.email_unchanged,
				message: "This is already your email address",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const existingUser = await this.prisma.user.findFirst({
			where: { email: newEmail },
			select: { id: true },
		});
		if (existingUser) {
			throw new AppException({
				code: ExceptionCodes.email_already_exists,
				message: "An account with this email address already exists",
				status: HttpStatus.CONFLICT,
			});
		}

		const code = generateUserVerificationCode();
		const token = generateUserVerificationToken();
		const codeHash = await hashUserVerificationCode(code);
		const userVerification = await this.prisma.userVerification.create({
			data: {
				email: newEmail,
				code: codeHash,
				token,
				numberOfFailedAttempts: 0,
				numberOfCodeTransfersViaEmail: 1,
				goal: UserVerificationGoals.emailChange,
				userId: authenticatedUserId,
			},
			select: { id: true, token: true },
		});

		await this.mailService.sendMail({
			receiver: newEmail,
			subject: "Confirm your new email address",
			content: `Your validation code is ${code}`,
		});

		return { userVerification };
	}

	async changeEmail(
		authenticatedUserId: string,
		{ userVerification }: CompleteEmailChangeInput,
	) {
		const verificationInDb =
			await this.userVerificationService.verifyIfUserVerificationCompleted({
				id: userVerification.id,
				token: userVerification.token,
				goal: UserVerificationGoals.emailChange,
			});

		if (isUserVerificationExpired(verificationInDb)) {
			throw new AppException({
				code: ExceptionCodes.verification_expired,
				message: "Verification attempt has expired",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (
			verificationInDb.userId !== authenticatedUserId ||
			!verificationInDb.email
		) {
			throw new AppException({
				code: ExceptionCodes.invalid_verification_data,
				message: "Invalid verification data",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (verificationInDb.goalAchievedAt) {
			throw new AppException({
				code: ExceptionCodes.verification_already_used,
				message: "This verification has already been used",
				status: HttpStatus.CONFLICT,
			});
		}

		const existingUser = await this.prisma.user.findFirst({
			where: {
				email: verificationInDb.email,
				NOT: { id: authenticatedUserId },
			},
			select: { id: true },
		});
		if (existingUser) {
			throw new AppException({
				code: ExceptionCodes.email_already_exists,
				message: "An account with this email address already exists",
				status: HttpStatus.CONFLICT,
			});
		}

		const user = await this.prisma.user.update({
			where: { id: authenticatedUserId },
			data: { email: verificationInDb.email },
			select: { email: true },
		});

		await this.prisma.userVerification.update({
			where: { id: verificationInDb.id },
			data: { goalAchievedAt: new Date() },
		});

		return { message: "Email updated successfully", email: user.email };
	}

	async followUser(authenticatedUserId: string, userId: string) {
		if (userId === authenticatedUserId) {
			throw new AppException({
				code: ExceptionCodes.cannot_follow_yourself,
				message: "You cannot follow yourself",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const targetUser = await this.prisma.user.findFirst({
			where: { id: userId, active: true },
			select: { id: true },
		});
		if (targetUser === null) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const block = await this.prisma.block.findFirst({
			where: {
				OR: [
					{ blockerId: authenticatedUserId, blockedId: userId },
					{ blockerId: userId, blockedId: authenticatedUserId },
				],
			},
			select: { blockerId: true },
		});
		if (block) {
			throw new AppException({
				code: ExceptionCodes.cannot_follow_blocked_user,
				message: "You cannot follow a user involved in a block",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const existingFollow = await this.prisma.follow.findUnique({
			where: {
				followerId_followingId: {
					followerId: authenticatedUserId,
					followingId: userId,
				},
			},
			select: { followerId: true },
		});

		const updatedTargetUser = existingFollow
			? await this.prisma.user.findUniqueOrThrow({
					where: { id: userId },
					select: { followersCount: true },
				})
			: await this.prisma.$transaction(async (tx) => {
					await tx.follow.create({
						data: { followerId: authenticatedUserId, followingId: userId },
					});
					await tx.user.update({
						where: { id: authenticatedUserId },
						data: { followingCount: { increment: 1 } },
					});
					return tx.user.update({
						where: { id: userId },
						data: { followersCount: { increment: 1 } },
						select: { followersCount: true },
					});
				});

		if (!existingFollow) {
			await this.notificationServiceClient.createNotification({
				recipientId: userId,
				initiatorId: authenticatedUserId,
				eventType: NotificationEventTypes.FOLLOW,
				groupKey: NotificationGroupKeyBuilder.buildFollow(),
			});
		}

		return {
			message: "Success",
			followedUser: {
				id: targetUser.id,
				isFollowedByAuthenticatedUser: true,
				followersCount: updatedTargetUser.followersCount,
			},
		};
	}

	async unfollowUser(authenticatedUserId: string, userId: string) {
		const targetUser = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { id: true, followersCount: true },
		});

		if (!targetUser) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const existingFollow = await this.prisma.follow.findUnique({
			where: {
				followerId_followingId: {
					followerId: authenticatedUserId,
					followingId: userId,
				},
			},
			select: { followerId: true },
		});

		if (existingFollow) {
			targetUser.followersCount = await this.prisma.$transaction(async (tx) => {
				await tx.follow.delete({
					where: {
						followerId_followingId: {
							followerId: authenticatedUserId,
							followingId: userId,
						},
					},
				});
				await tx.user.update({
					where: { id: authenticatedUserId },
					data: { followingCount: { decrement: 1 } },
				});
				const updatedTargetUser = await tx.user.update({
					where: { id: userId },
					data: { followersCount: { decrement: 1 } },
					select: { followersCount: true },
				});
				return updatedTargetUser.followersCount;
			});
			await this.notificationServiceClient.removeNotification({
				eventType: NotificationEventTypes.FOLLOW,
				recipientId: userId,
				initiatorId: authenticatedUserId,
				groupKey: NotificationGroupKeyBuilder.buildFollow(),
			});
		}

		return {
			message: "Success",
			unfollowedUser: {
				id: targetUser.id,
				isFollowedByAuthenticatedUser: false,
				followersCount: targetUser.followersCount,
			},
		};
	}

	async blockUser(authenticatedUserId: string, userId: string) {
		if (userId === authenticatedUserId) {
			throw new AppException({
				code: ExceptionCodes.cannot_block_yourself,
				message: "You cannot block yourself",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const targetUser = await this.prisma.user.findFirst({
			where: { id: userId, active: true },
			select: { id: true },
		});

		if (!targetUser) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		await this.prisma.block.upsert({
			where: {
				blockerId_blockedId: {
					blockerId: authenticatedUserId,
					blockedId: userId,
				},
			},
			create: { blockerId: authenticatedUserId, blockedId: userId },
			update: {},
		});

		const followRelationshipWhere = {
			OR: [
				{ followerId: authenticatedUserId, followingId: userId },
				{ followerId: userId, followingId: authenticatedUserId },
			],
		};
		const follows = await this.prisma.follow.findMany({
			where: followRelationshipWhere,
			select: { followerId: true },
		});

		if (follows.length > 0) {
			await this.prisma.follow.deleteMany({
				where: followRelationshipWhere,
			});
		}

		const authenticatedUserWasFollowing = follows.some(
			(follow) => follow.followerId === authenticatedUserId,
		);
		const targetUserWasFollowing = follows.some(
			(follow) => follow.followerId === userId,
		);
		if (authenticatedUserWasFollowing) {
			await this.notificationServiceClient.removeNotification({
				eventType: NotificationEventTypes.FOLLOW,
				recipientId: userId,
				initiatorId: authenticatedUserId,
				groupKey: NotificationGroupKeyBuilder.buildFollow(),
			});
		}
		if (targetUserWasFollowing) {
			await this.notificationServiceClient.removeNotification({
				eventType: NotificationEventTypes.FOLLOW,
				recipientId: authenticatedUserId,
				initiatorId: userId,
				groupKey: NotificationGroupKeyBuilder.buildFollow(),
			});
		}

		await this.prisma.user.update({
			where: { id: authenticatedUserId },
			data: {
				followingCount: authenticatedUserWasFollowing
					? { decrement: 1 }
					: undefined,
				followersCount: targetUserWasFollowing ? { decrement: 1 } : undefined,
			},
		});

		const updatedTargetUser = await this.prisma.user.update({
			where: { id: userId },
			data: {
				followersCount: authenticatedUserWasFollowing
					? { decrement: 1 }
					: undefined,
				followingCount: targetUserWasFollowing ? { decrement: 1 } : undefined,
			},
			select: {
				id: true,
				followersCount: true,
				followingCount: true,
			},
		});

		return {
			message: "Success",
			blockedUser: {
				...updatedTargetUser,
				isFollowedByAuthenticatedUser: false,
				isBlockedByAuthenticatedUser: true,
			},
		};
	}

	async unblockUser(authenticatedUserId: string, userId: string) {
		const targetUser = await this.prisma.user.findUnique({
			where: { id: userId },
		});
		if (!targetUser) {
			throw new AppException({
				code: ExceptionCodes.user_not_found,
				message: "User not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		await this.prisma.block.deleteMany({
			where: { blockerId: authenticatedUserId, blockedId: userId },
		});

		return { message: "Success" };
	}

	// --- Internal endpoints ---

	async getActiveUser(userId: string) {
		const user = await this.prisma.user.findFirst({
			where: { id: userId, active: true },
			select: {
				id: true,
				username: true,
				fullName: true,
				lowQualityProfilePictureFile: {
					select: { filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { filename: true },
				},
			},
		});

		return { user };
	}

	async getActiveUsersBatch(body: GetActiveUsersBatchInput) {
		const userIds = removeDuplicateStrings(body.userIds);
		if (userIds.length === 0) {
			return { users: [] };
		}

		const users = await this.prisma.user.findMany({
			where: {
				id: { in: userIds },
				active: true,
			},
			select: {
				id: true,
				username: true,
				fullName: true,
				lowQualityProfilePictureFile: {
					select: { filename: true },
				},
				bestQualityProfilePictureFile: {
					select: { filename: true },
				},
			},
		});

		return { users };
	}

	async checkBlockRelationships({
		userId,
		otherUserIds,
	}: CheckBlockRelationshipsInput) {
		const uniqueOtherUserIds = Array.from(
			new Set(otherUserIds.filter((otherUserId) => otherUserId !== userId)),
		);
		const relationships =
			await this.blockRelationshipsService.getBlockRelationships(
				userId,
				uniqueOtherUserIds,
			);

		return {
			blockedUserIds: Array.from(relationships.blockedByAuthenticatedUserIds),
			blockedByUserIds: Array.from(
				relationships.hasBlockedAuthenticatedUserIds,
			),
		};
	}

	async getFollowingIds(userId: string) {
		const follows = await this.prisma.follow.findMany({
			where: { followerId: userId },
			select: { followingId: true },
		});
		return { userIds: follows.map((follow) => follow.followingId) };
	}

	async updatePostCount(userId: string, { delta }: UpdatePostCountInput) {
		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { postCount: { increment: delta } },
			select: { postCount: true },
		});
		return { user: updatedUser };
	}

	async updateUnseenNotificationsCount(
		userId: string,
		{ delta }: UpdateUnseenNotificationsCountInput,
	) {
		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { unseenNotificationsCount: { increment: delta } },
			select: { unseenNotificationsCount: true },
		});
		return { user: updatedUser };
	}

	async resetUnseenNotificationCount(userId: string) {
		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { unseenNotificationsCount: 0 },
			select: { unseenNotificationsCount: true },
		});
		return { user: updatedUser };
	}
}
