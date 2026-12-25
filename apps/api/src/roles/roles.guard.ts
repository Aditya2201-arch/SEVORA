import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RoleStatus, RoleType } from "@prisma/client";
import { ROLES_KEY } from "./roles.decorator";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<RoleType[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles?.length) return true;

    const request = context.switchToHttp().getRequest<{
      user: { sub: string; activeRole: RoleType; sid?: string };
    }>();
    if (!requiredRoles.includes(request.user.activeRole)) {
      throw new ForbiddenException("The selected role is no longer active");
    }
    if (request.user.sid) {
      const session = await this.prisma.refreshSession.findUnique({
        where: { id: request.user.sid },
        select: { userId: true, activeRole: true, revokedAt: true, expiresAt: true },
      });
      if (
        !session
        || session.userId !== request.user.sub
        || session.revokedAt
        || session.expiresAt <= new Date()
      ) {
        throw new UnauthorizedException("Session expired. Sign in again.");
      }
      if (session.activeRole !== request.user.activeRole) {
        throw new ForbiddenException("The selected role is no longer active");
      }
    }

    const assignment = await this.prisma.userRole.findUnique({
      where: {
        userId_role: {
          userId: request.user.sub,
          role: request.user.activeRole,
        },
      },
    });

    if (
      !assignment ||
      assignment.status !== RoleStatus.ACTIVE ||
      !requiredRoles.includes(assignment.role)
    ) {
      throw new ForbiddenException("This role is not active or permitted");
    }
    return true;
  }
}
