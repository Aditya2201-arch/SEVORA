import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { RoleStatus, RoleType } from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.decorator";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async me(userId: string, sessionId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    if (!user) throw new NotFoundException("User not found");
    const session = sessionId
      ? await this.prisma.refreshSession.findFirst({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { activeRole: true },
      })
      : null;
    if (sessionId && !session) throw new UnauthorizedException("Session expired. Sign in again.");
    return {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      activeRole: session?.activeRole ?? user.activeRole,
      roles: user.roles.map((role) => ({
        role: role.role,
        status: role.status,
        verifiedAt: role.verifiedAt,
      })),
    };
  }

  async updateProfile(userId: string, displayName: string) {
    const name = displayName.trim();
    if (name.length < 2 || name.length > 80) {
      throw new BadRequestException("Your name must be between 2 and 80 characters.");
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { displayName: name },
    });
    return this.me(userId);
  }

  async selectInitialRoles(
    userId: string,
    roles: Array<"CUSTOMER" | "KITCHEN" | "RIDER">,
    displayName?: string,
  ) {
    const uniqueRoles = [...new Set<RoleType>([
      RoleType.CUSTOMER,
      ...roles.map((role) => RoleType[role]),
    ])];
    if (!uniqueRoles.includes(RoleType.CUSTOMER)) {
      uniqueRoles.unshift(RoleType.CUSTOMER);
    }
    const name = displayName?.trim();
    if (displayName !== undefined && (!name || name.length < 2 || name.length > 80)) {
      throw new BadRequestException("Your name must be between 2 and 80 characters.");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { displayName: name },
      });
      await Promise.all(
        uniqueRoles.map((role) =>
          tx.userRole.upsert({
            where: { userId_role: { userId, role } },
            update: {},
            create: {
              userId,
              role,
              status: role === RoleType.CUSTOMER ? RoleStatus.ACTIVE : RoleStatus.PENDING,
            },
          }),
        ),
      );
    });
    return this.me(userId);
  }

  async addRole(userId: string, role: "KITCHEN" | "RIDER") {
    const roleType = RoleType[role];
    await this.prisma.userRole.upsert({
      where: { userId_role: { userId, role: roleType } },
      update: {},
      create: { userId, role: roleType, status: RoleStatus.PENDING },
    });
    return this.me(userId);
  }

  async switchRole(
    userId: string,
    role: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN" | "STAFF",
    sessionId?: string,
    currentSessionRole?: RoleType,
  ) {
    const roleType = RoleType[role];
    const assignment = await this.prisma.userRole.findUnique({
      where: { userId_role: { userId, role: roleType } },
    });
    if (!assignment || assignment.status !== RoleStatus.ACTIVE) {
      throw new ForbiddenException("Role is not active");
    }
    const user = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      if (sessionId) {
        const session = await tx.refreshSession.findFirst({
          where: {
            id: sessionId,
            userId,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: { activeRole: true },
        });
        if (!session) throw new UnauthorizedException("Session expired. Sign in again.");
        if (session.activeRole !== currentSessionRole) {
          throw new ForbiddenException("The selected role is no longer active");
        }
      }

      if (currentSessionRole === RoleType.KITCHEN && roleType === RoleType.CUSTOMER) {
        const otherKitchenSessions = sessionId
          ? await tx.refreshSession.count({
            where: {
              userId,
              id: { not: sessionId },
              activeRole: RoleType.KITCHEN,
              revokedAt: null,
              expiresAt: { gt: now },
            },
          })
          : 0;
        if (otherKitchenSessions === 0) {
          await tx.kitchen.updateMany({
            where: { ownerId: userId },
            data: { online: false },
          });
        }
      }
      if (currentSessionRole === RoleType.RIDER && roleType !== RoleType.RIDER) {
        const otherRiderSessions = sessionId
          ? await tx.refreshSession.count({
            where: {
              userId,
              id: { not: sessionId },
              activeRole: RoleType.RIDER,
              revokedAt: null,
              expiresAt: { gt: now },
            },
          })
          : 0;
        if (otherRiderSessions === 0) {
          await tx.rider.updateMany({
            where: { userId },
            data: { online: false },
          });
        }
      }
      if (sessionId) {
        await tx.refreshSession.update({
          where: { id: sessionId },
          data: { activeRole: roleType },
        });
      }
      return tx.user.update({
        where: { id: userId },
        data: { activeRole: roleType },
        include: { roles: true },
      });
    });
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      activeRole: roleType,
      roles: user.roles.map((item) => item.role),
      ...(sessionId ? { sid: sessionId } : {}),
    });
    return { accessToken, activeRole: roleType };
  }

  async pendingApprovals() {
    return this.prisma.userRole.findMany({
      where: { role: { in: [RoleType.KITCHEN, RoleType.RIDER] }, status: RoleStatus.PENDING },
      include: { user: { select: { id: true, phone: true, displayName: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async staffUsers() {
    return this.prisma.userRole.findMany({
      where: { role: RoleType.STAFF, status: RoleStatus.ACTIVE },
      include: { user: { select: { id: true, phone: true, displayName: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async addStaffRole(actor: AuthenticatedUser, phoneInput: string) {
    const digits = phoneInput.replace(/\D/g, "");
    const phone = digits.length === 10
      ? `+91${digits}`
      : digits.length === 12 && digits.startsWith("91")
        ? `+${digits}`
        : `+${digits}`;
    if (digits.length < 10 || digits.length > 15) {
      throw new BadRequestException("Enter a valid staff phone number");
    }
    const user = await this.prisma.user.findUnique({
      where: { phone },
      select: { id: true, phone: true, displayName: true },
    });
    if (!user) throw new NotFoundException("The staff member must sign in once before they can be added");

    const role = await this.prisma.$transaction(async (tx) => {
      const staffRole = await tx.userRole.upsert({
        where: { userId_role: { userId: user.id, role: RoleType.STAFF } },
        update: { status: RoleStatus.ACTIVE, verifiedAt: new Date() },
        create: {
          userId: user.id,
          role: RoleType.STAFF,
          status: RoleStatus.ACTIVE,
          verifiedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.sub,
          action: "GRANT_STAFF_ROLE",
          entityType: "USER_ROLE",
          entityId: staffRole.id,
          metadata: { userId: user.id, phone: user.phone },
        },
      });
      return staffRole;
    });
    return { ...role, user };
  }

  async approveRole(actor: AuthenticatedUser, roleId: string) {
    const role = await this.prisma.userRole.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException("Role request not found");
    if (role.role === RoleType.CUSTOMER || role.role === RoleType.ADMIN) {
      throw new BadRequestException("Only kitchen and rider roles require approval");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const approved = await tx.userRole.update({
        where: { id: roleId },
        data: { status: RoleStatus.ACTIVE, verifiedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.sub,
          action: "APPROVE_ROLE",
          entityType: "USER_ROLE",
          entityId: roleId,
          metadata: { role: role.role, userId: role.userId },
        },
      });
      return approved;
    });
    return updated;
  }

  async rejectRole(actor: AuthenticatedUser, roleId: string) {
    const role = await this.prisma.userRole.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException("Role request not found");
    const updated = await this.prisma.$transaction(async (tx) => {
      const rejected = await tx.userRole.update({
        where: { id: roleId },
        data: { status: RoleStatus.REJECTED },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.sub,
          action: "REJECT_ROLE",
          entityType: "USER_ROLE",
          entityId: roleId,
          metadata: { role: role.role, userId: role.userId },
        },
      });
      return rejected;
    });
    return updated;
  }
}
