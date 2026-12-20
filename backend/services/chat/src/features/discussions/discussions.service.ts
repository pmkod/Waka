import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/core/exceptions/app.exception";
import { ExceptionCodes } from "@/core/exceptions/exception.codes";
import { PrismaService } from "@/core/prisma/prisma.service";
import {
	type UserProfileDto,
	UserServiceClient,
} from "@/core/service-clients/user-service.client";
import {
	buildMessageMediaResponse,
	buildMessageResponse,
	messageDetailsSelect,
} from "@/features/messages/messages.presenter";
import { Prisma } from "@/generated/prisma/client";
import { uniqueOtherUserIds } from "./discussions.functions";
import type {
	AddDiscussionMembersInput,
	CreateDiscussionInput,
	GetDiscussionMediaQuery,
	GetDiscussionsQuery,
	MarkDiscussionReadInput,
	UpdateDiscussionInput,
	UpdateDiscussionMemberInput,
} from "./discussions.validation-schemas";

export const discussionDetailsInclude = {
	members: {
		where: { hasLeft: false },
		orderBy: { joinedAt: "asc" },
	},
	lastMessage: { select: messageDetailsSelect },
} satisfies Prisma.DiscussionInclude;

export type DiscussionDetails = Prisma.DiscussionGetPayload<{
	include: typeof discussionDetailsInclude;
}>;

@Injectable()
export class DiscussionsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly userServiceClient: UserServiceClient,
	) {}

	async getActiveMembership(discussionId: string, userId: string) {
		const membership = await this.prisma.discussionMember.findUnique({
			where: { discussionId_userId: { discussionId, userId } },
			include: { discussion: true },
		});

		if (
			!membership ||
			membership.hasLeft ||
			membership.isDeleted ||
			membership.discussion.deletedAt
		) {
			throw new AppException({
				code: ExceptionCodes.discussion_not_found,
				message: "Discussion not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		return membership;
	}

	async requireGroupManager(discussionId: string, userId: string) {
		const membership = await this.getActiveMembership(discussionId, userId);
		if (membership.discussion.type !== "GROUP") {
			throw new AppException({
				code: ExceptionCodes.group_operation_required,
				message: "This operation is only available for group discussions",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
			throw new AppException({
				code: ExceptionCodes.group_manager_required,
				message: "Group manager permissions are required",
				status: HttpStatus.FORBIDDEN,
			});
		}

		return membership;
	}

	async getUnreadMessageCount(
		discussionId: string,
		userId: string,
		lastReadAt: Date,
	) {
		return await this.prisma.message.count({
			where: {
				discussionId,
				senderId: { not: userId },
				createdAt: { gt: lastReadAt },
				deletedAt: null,
			},
		});
	}

	async buildDiscussionResponses(
		discussions: DiscussionDetails[],
		authenticatedUserId: string,
	) {
		const userIds = Array.from(
			new Set(
				discussions.flatMap((discussion) => [
					...discussion.members.map((member) => member.userId),
					...(discussion.lastMessage
						? [
								discussion.lastMessage.senderId,
								discussion.lastMessage.parentMessage?.senderId,
							].filter((value): value is string => Boolean(value))
						: []),
				]),
			),
		);
		const usersMap = new Map<string, UserProfileDto>();
		if (userIds.length > 0) {
			const [{ users }, relationships] = await Promise.all([
				this.userServiceClient.fetchActiveUsersBatch(userIds),
				this.userServiceClient.checkBlockRelationships(
					authenticatedUserId,
					userIds,
				),
			]);
			const blockedUserIds = new Set(relationships.blockedUserIds);
			const blockedByUserIds = new Set(relationships.blockedByUserIds);

			for (const user of users) {
				usersMap.set(user.id, {
					...user,
					isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
					hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
				});
			}
		}

		return await Promise.all(
			discussions.map(async (discussion) => {
				const authenticatedMembership = discussion.members.find(
					(member) => member.userId === authenticatedUserId,
				);
				const unreadCount = authenticatedMembership
					? await this.getUnreadMessageCount(
							discussion.id,
							authenticatedUserId,
							authenticatedMembership.lastReadAt,
						)
					: 0;

				return {
					id: discussion.id,
					type: discussion.type,
					name: discussion.name,
					description: discussion.description,
					isStarted: discussion.isStarted,
					creatorId: discussion.creatorId,
					lastActivityAt: discussion.lastActivityAt,
					createdAt: discussion.createdAt,
					updatedAt: discussion.updatedAt,
					currentUserRole: authenticatedMembership?.role ?? null,
					currentUserIsBlocked: authenticatedMembership?.isBlocked ?? false,
					unreadCount,
					members: discussion.members.map((member) => ({
						userId: member.userId,
						role: member.role,
						joinedAt: member.joinedAt,
						lastReadAt: member.lastReadAt,
						user: usersMap.get(member.userId) ?? null,
					})),
					lastMessage: discussion.lastMessage
						? buildMessageResponse(discussion.lastMessage, usersMap)
						: null,
				};
			}),
		);
	}

	async getDiscussions(
		authenticatedUserId: string,
		query: GetDiscussionsQuery,
	) {
		const { limit, cursorActivityAt, cursorId } = query;
		if (Boolean(cursorActivityAt) !== Boolean(cursorId)) {
			throw new AppException({
				message: "cursorActivityAt and cursorId must be provided together",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const cursorDate = cursorActivityAt ? new Date(cursorActivityAt) : null;
		const hasCursor = cursorDate && cursorId;

		const discussions = await this.prisma.discussion.findMany({
			where: {
				deletedAt: null,
				members: {
					some: {
						userId: authenticatedUserId,
						hasLeft: false,
						isDeleted: false,
					},
				},
				AND: [
					{
						OR: [
							{ isStarted: true },
							{ isStarted: false, creatorId: authenticatedUserId },
						],
					},
					...(hasCursor
						? [
								{
									OR: [
										{ lastActivityAt: { lt: cursorDate } },
										{
											lastActivityAt: cursorDate,
											id: { lt: cursorId },
										},
									],
								},
							]
						: []),
				],
			},
			include: discussionDetailsInclude,
			orderBy: [{ lastActivityAt: "desc" }, { id: "desc" }],
			take: limit + 1,
		});

		const hasNextPage = discussions.length > limit;
		const pageDiscussions = hasNextPage
			? discussions.slice(0, limit)
			: discussions;
		const presentedDiscussions = await this.buildDiscussionResponses(
			pageDiscussions,
			authenticatedUserId,
		);
		const lastDiscussion = pageDiscussions.at(-1);

		return {
			discussions: presentedDiscussions,
			pagination: {
				limit,
				hasNextPage,
				nextCursor:
					hasNextPage && lastDiscussion
						? {
								activityAt: lastDiscussion.lastActivityAt,
								id: lastDiscussion.id,
							}
						: null,
			},
		};
	}

	async getDiscussion(authenticatedUserId: string, discussionId: string) {
		await this.getActiveMembership(discussionId, authenticatedUserId);

		const discussion = await this.prisma.discussion.findUnique({
			where: { id: discussionId },
			include: discussionDetailsInclude,
		});
		if (!discussion) {
			throw new AppException({
				code: ExceptionCodes.discussion_not_found,
				message: "Discussion not found",
				status: HttpStatus.NOT_FOUND,
			});
		}

		const [presentedDiscussion] = await this.buildDiscussionResponses(
			[discussion],
			authenticatedUserId,
		);
		return { discussion: presentedDiscussion };
	}

	async getDiscussionMedia(
		authenticatedUserId: string,
		discussionId: string,
		query: GetDiscussionMediaQuery,
	) {
		const { limit, cursorCreatedAt, cursorId } = query;
		await this.getActiveMembership(discussionId, authenticatedUserId);

		if (Boolean(cursorCreatedAt) !== Boolean(cursorId)) {
			throw new AppException({
				message: "cursorCreatedAt and cursorId must be provided together",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const cursorDate = cursorCreatedAt ? new Date(cursorCreatedAt) : null;
		const media = await this.prisma.messageMedia.findMany({
			where: {
				message: { discussionId, deletedAt: null },
				...(cursorDate && cursorId
					? {
							OR: [
								{ createdAt: { lt: cursorDate } },
								{ createdAt: cursorDate, id: { lt: cursorId } },
							],
						}
					: {}),
			},
			select: {
				id: true,
				type: true,
				url: true,
				fileName: true,
				mimeType: true,
				position: true,
				lowQualityFileName: true,
				highQualityFileName: true,
				width: true,
				height: true,
				createdAt: true,
				message: {
					select: { id: true, senderId: true, content: true, createdAt: true },
				},
			},
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1,
		});

		const hasNextPage = media.length > limit;
		const pageMedia = hasNextPage ? media.slice(0, limit) : media;
		const lastMedia = pageMedia.at(-1);

		return {
			media: pageMedia.map((item) => ({
				...buildMessageMediaResponse(item, item.message.id),
				createdAt: item.createdAt,
				message: item.message,
			})),
			pagination: {
				limit,
				hasNextPage,
				nextCursor:
					hasNextPage && lastMedia
						? { createdAt: lastMedia.createdAt, id: lastMedia.id }
						: null,
			},
		};
	}

	async createDiscussion(
		authenticatedUserId: string,
		data: CreateDiscussionInput,
	) {
		const memberIds = uniqueOtherUserIds(data.memberIds, authenticatedUserId);

		if (data.type === "PRIVATE" && memberIds.length !== 1) {
			throw new AppException({
				code: ExceptionCodes.invalid_private_discussion_members,
				message: "A private discussion requires exactly one other member",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (data.type === "GROUP" && memberIds.length < 2) {
			throw new AppException({
				code: ExceptionCodes.insufficient_group_members,
				message: "A group discussion requires at least two other members",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (data.type === "GROUP" && !data.name) {
			throw new AppException({
				code: ExceptionCodes.group_name_required,
				message: "A group discussion requires a name",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (data.type === "PRIVATE" && (data.name || data.description)) {
			throw new AppException({
				code: ExceptionCodes.private_discussion_details_forbidden,
				message: "Private discussions cannot have a name or description",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const [{ users }, relationships] = await Promise.all([
			this.userServiceClient.fetchActiveUsersBatch(memberIds),
			this.userServiceClient.checkBlockRelationships(
				authenticatedUserId,
				memberIds,
			),
		]);
		const blockedUserIds = new Set(relationships.blockedUserIds);
		const blockedByUserIds = new Set(relationships.blockedByUserIds);
		const usersMap = new Map(
			users.map((user) => [
				user.id,
				{
					...user,
					isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
					hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
				},
			]),
		);
		const missingUserIds = memberIds.filter((userId) => !usersMap.has(userId));
		if (missingUserIds.length > 0) {
			throw new AppException({
				code: ExceptionCodes.users_not_found,
				message: `Users not found: ${missingUserIds.join(", ")}`,
				status: HttpStatus.NOT_FOUND,
			});
		}
		const blockedUser = memberIds.find((userId) => {
			const user = usersMap.get(userId);
			return (
				user?.isBlockedByAuthenticatedUser ||
				user?.hasBlockedAuthenticatedInUser
			);
		});
		if (blockedUser) {
			throw new AppException({
				code: ExceptionCodes.blocked_user_in_discussion,
				message: "A discussion cannot include a blocked user",
				status: HttpStatus.FORBIDDEN,
			});
		}

		if (data.type === "PRIVATE") {
			const otherUserId = memberIds[0];
			if (!otherUserId) {
				throw new AppException({
					code: ExceptionCodes.private_discussion_member_missing,
					message: "Private discussion member missing",
					status: HttpStatus.INTERNAL_SERVER_ERROR,
				});
			}

			let privateDiscussionResult:
				| {
						created: boolean;
						discussion: DiscussionDetails;
				  }
				| undefined;

			for (let attempt = 1; attempt <= 3; attempt += 1) {
				try {
					privateDiscussionResult = await this.prisma.$transaction(
						async (tx) => {
							const existingDiscussion = await tx.discussion.findFirst({
								where: {
									type: "PRIVATE",
									deletedAt: null,
									AND: [
										{
											members: {
												some: {
													userId: authenticatedUserId,
													hasLeft: false,
												},
											},
										},
										{
											members: {
												some: { userId: otherUserId, hasLeft: false },
											},
										},
										{
											members: {
												none: {
													userId: {
														notIn: [authenticatedUserId, otherUserId],
													},
													hasLeft: false,
												},
											},
										},
									],
								},
								include: discussionDetailsInclude,
							});
							if (existingDiscussion) {
								return { created: false, discussion: existingDiscussion };
							}

							const now = new Date();
							const discussion = await tx.discussion.create({
								data: {
									type: "PRIVATE",
									creatorId: authenticatedUserId,
									members: {
										create: [authenticatedUserId, otherUserId].map(
											(userId) => ({
												userId,
												role: "MEMBER",
												lastReadAt: now,
											}),
										),
									},
								},
								include: discussionDetailsInclude,
							});
							return { created: true, discussion };
						},
						{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
					);
					break;
				} catch (error) {
					const canRetry =
						error instanceof Prisma.PrismaClientKnownRequestError &&
						error.code === "P2034" &&
						attempt < 3;
					if (!canRetry) throw error;
				}
			}

			if (!privateDiscussionResult) {
				throw new AppException({
					code: ExceptionCodes.private_discussion_creation_failed,
					message: "Unable to create the private discussion",
					status: HttpStatus.INTERNAL_SERVER_ERROR,
				});
			}
			await this.prisma.discussionMember.update({
				where: {
					discussionId_userId: {
						discussionId: privateDiscussionResult.discussion.id,
						userId: authenticatedUserId,
					},
				},
				data: { isDeleted: false, isBlocked: false },
			});
			const authenticatedMembership =
				privateDiscussionResult.discussion.members.find(
					(member) => member.userId === authenticatedUserId,
				);
			if (authenticatedMembership) {
				authenticatedMembership.isDeleted = false;
				authenticatedMembership.isBlocked = false;
			}
			const [presentedDiscussion] = await this.buildDiscussionResponses(
				[privateDiscussionResult.discussion],
				authenticatedUserId,
			);
			return {
				created: privateDiscussionResult.created,
				discussion: presentedDiscussion,
			};
		}

		const now = new Date();
		const discussion = await this.prisma.discussion.create({
			data: {
				type: "GROUP",
				name: data.name,
				description: data.description || null,
				creatorId: authenticatedUserId,
				members: {
					create: [
						{
							userId: authenticatedUserId,
							role: "OWNER",
							lastReadAt: now,
						},
						...memberIds.map((userId) => ({
							userId,
							role: "MEMBER" as const,
							lastReadAt: now,
						})),
					],
				},
			},
			include: discussionDetailsInclude,
		});
		const [presentedDiscussion] = await this.buildDiscussionResponses(
			[discussion],
			authenticatedUserId,
		);
		return { created: true, discussion: presentedDiscussion };
	}

	async updateDiscussion(
		authenticatedUserId: string,
		discussionId: string,
		data: UpdateDiscussionInput,
	) {
		await this.requireGroupManager(discussionId, authenticatedUserId);

		const discussion = await this.prisma.discussion.update({
			where: { id: discussionId },
			data: {
				...(data.name !== undefined ? { name: data.name } : {}),
				...(data.description !== undefined
					? { description: data.description || null }
					: {}),
			},
			include: discussionDetailsInclude,
		});
		const [presentedDiscussion] = await this.buildDiscussionResponses(
			[discussion],
			authenticatedUserId,
		);
		return { discussion: presentedDiscussion };
	}

	async deleteDiscussion(authenticatedUserId: string, discussionId: string) {
		await this.getActiveMembership(discussionId, authenticatedUserId);

		await this.prisma.discussionMember.update({
			where: {
				discussionId_userId: {
					discussionId,
					userId: authenticatedUserId,
				},
			},
			data: { isDeleted: true },
		});
		return { message: "Discussion deleted successfully" };
	}

	async markDiscussionRead(
		authenticatedUserId: string,
		discussionId: string,
		body: MarkDiscussionReadInput,
	) {
		await this.getActiveMembership(discussionId, authenticatedUserId);

		let readAt = new Date();
		if (body.messageId) {
			const message = await this.prisma.message.findFirst({
				where: { id: body.messageId, discussionId },
				select: { createdAt: true },
			});
			if (!message) {
				throw new AppException({
					message: "Message not found in this discussion",
					status: HttpStatus.NOT_FOUND,
				});
			}
			readAt = message.createdAt;
		}

		await this.prisma.discussionMember.updateMany({
			where: {
				discussionId,
				userId: authenticatedUserId,
				hasLeft: false,
				isDeleted: false,
				lastReadAt: { lt: readAt },
			},
			data: { lastReadAt: readAt },
		});
		const membership = await this.prisma.discussionMember.findUniqueOrThrow({
			where: {
				discussionId_userId: { discussionId, userId: authenticatedUserId },
			},
			select: { lastReadAt: true },
		});
		const unreadCount = await this.getUnreadMessageCount(
			discussionId,
			authenticatedUserId,
			membership.lastReadAt,
		);

		return { readAt: membership.lastReadAt, unreadCount };
	}

	async addDiscussionMembers(
		authenticatedUserId: string,
		discussionId: string,
		body: AddDiscussionMembersInput,
	) {
		await this.requireGroupManager(discussionId, authenticatedUserId);

		const uniqueUserIds = uniqueOtherUserIds(body.userIds, authenticatedUserId);
		if (uniqueUserIds.length === 0) {
			throw new AppException({
				code: ExceptionCodes.no_new_member,
				message: "No new member was provided",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const [{ users }, relationships] = await Promise.all([
			this.userServiceClient.fetchActiveUsersBatch(uniqueUserIds),
			this.userServiceClient.checkBlockRelationships(
				authenticatedUserId,
				uniqueUserIds,
			),
		]);
		const blockedUserIds = new Set(relationships.blockedUserIds);
		const blockedByUserIds = new Set(relationships.blockedByUserIds);
		const usersMap = new Map(
			users.map((user) => [
				user.id,
				{
					...user,
					isBlockedByAuthenticatedUser: blockedUserIds.has(user.id),
					hasBlockedAuthenticatedInUser: blockedByUserIds.has(user.id),
				},
			]),
		);
		const missingUserIds = uniqueUserIds.filter(
			(userId) => !usersMap.has(userId),
		);
		if (missingUserIds.length > 0) {
			throw new AppException({
				code: ExceptionCodes.users_not_found,
				message: `Users not found: ${missingUserIds.join(", ")}`,
				status: HttpStatus.NOT_FOUND,
			});
		}
		const blockedUser = uniqueUserIds.find((userId) => {
			const user = usersMap.get(userId);
			return (
				user?.isBlockedByAuthenticatedUser ||
				user?.hasBlockedAuthenticatedInUser
			);
		});
		if (blockedUser) {
			throw new AppException({
				code: ExceptionCodes.blocked_user_in_group,
				message: "A group cannot include a blocked user",
				status: HttpStatus.FORBIDDEN,
			});
		}

		const activeMembers = await this.prisma.discussionMember.findMany({
			where: {
				discussionId,
				userId: { in: uniqueUserIds },
				hasLeft: false,
			},
			select: { userId: true },
		});
		const activeUserIds = new Set(activeMembers.map((member) => member.userId));
		const addedUserIds = uniqueUserIds.filter(
			(userId) => !activeUserIds.has(userId),
		);
		const now = new Date();

		await this.prisma.$transaction(
			addedUserIds.map((userId) =>
				this.prisma.discussionMember.upsert({
					where: { discussionId_userId: { discussionId, userId } },
					create: {
						discussionId,
						userId,
						role: "MEMBER",
						joinedAt: now,
						lastReadAt: now,
					},
					update: {
						role: "MEMBER",
						joinedAt: now,
						lastReadAt: now,
						hasLeft: false,
						isDeleted: false,
						isBlocked: false,
					},
				}),
			),
		);

		return { addedUserIds, addedCount: addedUserIds.length };
	}

	async updateDiscussionMember(
		authenticatedUserId: string,
		discussionId: string,
		userId: string,
		body: UpdateDiscussionMemberInput,
	) {
		const { role, isBlocked } = body;
		const actorMembership = await this.getActiveMembership(
			discussionId,
			authenticatedUserId,
		);
		if (isBlocked !== undefined) {
			if (userId !== authenticatedUserId) {
				throw new AppException({
					code: ExceptionCodes.own_blocked_state_only,
					message: "Members can only change their own blocked state",
					status: HttpStatus.FORBIDDEN,
				});
			}
			const member = await this.prisma.discussionMember.update({
				where: { discussionId_userId: { discussionId, userId } },
				data: { isBlocked },
				select: { userId: true, role: true, joinedAt: true, isBlocked: true },
			});
			return { member };
		}

		if (!role) {
			throw new AppException({
				code: ExceptionCodes.member_role_missing,
				message: "Member role missing",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		if (
			actorMembership.discussion.type !== "GROUP" ||
			actorMembership.role !== "OWNER"
		) {
			throw new AppException({
				code: ExceptionCodes.group_owner_required_to_change_roles,
				message: "Only the group owner can change member roles",
				status: HttpStatus.FORBIDDEN,
			});
		}
		if (userId === authenticatedUserId) {
			throw new AppException({
				code: ExceptionCodes.owner_cannot_change_own_role,
				message: "The owner cannot change their own role",
				status: HttpStatus.BAD_REQUEST,
			});
		}

		const targetMembership = await this.prisma.discussionMember.findUnique({
			where: { discussionId_userId: { discussionId, userId } },
		});
		if (!targetMembership || targetMembership.hasLeft) {
			throw new AppException({
				code: ExceptionCodes.group_member_not_found,
				message: "Group member not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		if (targetMembership.role === "OWNER") {
			throw new AppException({
				code: ExceptionCodes.owner_role_change_forbidden,
				message: "The owner role cannot be changed here",
				status: HttpStatus.CONFLICT,
			});
		}

		const member = await this.prisma.discussionMember.update({
			where: { discussionId_userId: { discussionId, userId } },
			data: { role },
			select: { userId: true, role: true, joinedAt: true },
		});
		return { member };
	}

	async removeDiscussionMember(
		authenticatedUserId: string,
		discussionId: string,
		userId: string,
	) {
		const isLeaving = userId === authenticatedUserId;
		const actorMembership = isLeaving
			? await this.getActiveMembership(discussionId, authenticatedUserId)
			: await this.requireGroupManager(discussionId, authenticatedUserId);

		if (actorMembership.discussion.type !== "GROUP") {
			throw new AppException({
				code: ExceptionCodes.member_cannot_leave_private_discussion,
				message: "Members cannot leave a private discussion",
				status: HttpStatus.BAD_REQUEST,
			});
		}
		const targetMembership = await this.prisma.discussionMember.findUnique({
			where: { discussionId_userId: { discussionId, userId } },
		});
		if (!targetMembership || targetMembership.hasLeft) {
			throw new AppException({
				code: ExceptionCodes.group_member_not_found,
				message: "Group member not found",
				status: HttpStatus.NOT_FOUND,
			});
		}
		if (!isLeaving) {
			if (targetMembership.role === "OWNER") {
				throw new AppException({
					code: ExceptionCodes.group_owner_cannot_be_removed,
					message: "The group owner cannot be removed",
					status: HttpStatus.FORBIDDEN,
				});
			}
			if (
				targetMembership.role === "ADMIN" &&
				actorMembership.role !== "OWNER"
			) {
				throw new AppException({
					code: ExceptionCodes.owner_required_to_remove_admin,
					message: "Only the owner can remove an administrator",
					status: HttpStatus.FORBIDDEN,
				});
			}
		}

		await this.prisma.$transaction(async (tx) => {
			if (isLeaving && targetMembership.role === "OWNER") {
				const successor = await tx.discussionMember.findFirst({
					where: {
						discussionId,
						userId: { not: userId },
						hasLeft: false,
					},
					orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
					select: { discussionId: true, userId: true },
				});
				if (successor) {
					await tx.discussionMember.update({
						where: {
							discussionId_userId: {
								discussionId: successor.discussionId,
								userId: successor.userId,
							},
						},
						data: { role: "OWNER" },
					});
				}
			}

			await tx.discussionMember.update({
				where: { discussionId_userId: { discussionId, userId } },
				data: { hasLeft: true, isDeleted: true, isBlocked: false },
			});
		});

		return {
			message: isLeaving
				? "Left discussion successfully"
				: "Discussion member removed successfully",
			userId,
		};
	}
}
