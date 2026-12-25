import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { RoleType } from "@prisma/client";

export interface AuthenticatedUser {
  sub: string;
  activeRole: RoleType;
  roles: RoleType[];
  sid?: string;
}

export const AuthUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
