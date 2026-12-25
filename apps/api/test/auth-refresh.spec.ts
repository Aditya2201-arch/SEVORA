import { JwtService } from "@nestjs/jwt";
import { RoleType } from "@prisma/client";
import { AuthService } from "../src/auth/auth.service";
import { OtpProvider } from "../src/auth/otp-provider";
import { PrismaService } from "../src/prisma/prisma.service";

describe("AuthService.refresh", () => {
  it("preserves the role attached to the refresh session", async () => {
    const tx = {
      refreshSession: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ activeRole: RoleType.KITCHEN }),
      },
    };
    const prisma = {
      refreshSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: "session-1",
          userId: "user-1",
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          user: {
            id: "user-1",
            roles: [{ role: RoleType.CUSTOMER }, { role: RoleType.KITCHEN }],
          },
        }),
      },
      $transaction: jest.fn((callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
    } as unknown as PrismaService;
    const jwt = { signAsync: jest.fn().mockResolvedValue("access-token") } as unknown as JwtService;
    const otpProvider = {} as OtpProvider;
    const service = new AuthService(prisma, jwt, otpProvider);

    await service.refresh("refresh-token");

    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: "user-1",
      activeRole: RoleType.KITCHEN,
      roles: [RoleType.CUSTOMER, RoleType.KITCHEN],
      sid: "session-1",
    });
  });
});
