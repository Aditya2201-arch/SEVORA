import { ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import { RolesGuard } from "../src/roles/roles.guard";

describe("RolesGuard", () => {
  const createGuard = (sessionRole: RoleType) => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([RoleType.ADMIN]),
    } as unknown as Reflector;
    const prisma = {
      refreshSession: {
        findUnique: jest.fn().mockResolvedValue({
          userId: "user-1",
          activeRole: sessionRole,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      },
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ role: RoleType.ADMIN, status: RoleStatus.ACTIVE }),
      },
    } as unknown as PrismaService;
    const guard = new RolesGuard(reflector, prisma);
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: "user-1", activeRole: RoleType.ADMIN, sid: "session-1" },
        }),
      }),
    };
    return { guard, context, prisma };
  };

  it("allows the role assigned to this active session", async () => {
    const { guard, context } = createGuard(RoleType.ADMIN);

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
  });

  it("rejects a token whose role no longer matches its own session", async () => {
    const { guard, context } = createGuard(RoleType.CUSTOMER);

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
