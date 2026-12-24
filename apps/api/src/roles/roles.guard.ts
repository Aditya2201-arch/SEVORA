import { CanActivate, ExecutionContext, Injectable, ForbiddenException } from "@nestjs/common";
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
      user: { sub: string; activeRole: RoleType };
    }>();
    const user = await this.prisma.user.findUnique({
      where: { id: request.user.sub },
      select: { activeRole: true },
    });
    if (!user || user.activeRole !== request.user.activeRole) {
      throw new ForbiddenException("The selected role is no longer active");
    }

    const assignment = await this.prisma.userRole.findUnique({
      where: {
        userId_role: {
          userId: request.user.sub,
          role: requiredRoles.includes(request.user.activeRole)
            ? request.user.activeRole
            : requiredRoles[0],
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
