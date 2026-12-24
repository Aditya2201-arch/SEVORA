import { JwtService } from "@nestjs/jwt";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import { RolesService } from "../src/roles/roles.service";

describe("RolesService.switchRole", () => {
  const createService = () => {
    const transaction = {
      kitchen: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      rider: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      user: {
        update: jest.fn().mockResolvedValue({
          id: "user-1",
          roles: [{ role: RoleType.RIDER }],
        }),
      },
    };
    const prisma = {
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ status: RoleStatus.ACTIVE }),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction),
      ),
    } as unknown as PrismaService;
    const jwt = {
      signAsync: jest.fn().mockResolvedValue("access-token"),
    } as unknown as JwtService;

    return { service: new RolesService(prisma, jwt), transaction };
  };

  it.each(["CUSTOMER", "KITCHEN"] as const)(
    "turns rider availability off when switching to %s",
    async (role) => {
      const { service, transaction } = createService();

      await service.switchRole("user-1", role);

      expect(transaction.rider.updateMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
        data: { online: false },
      });
    },
  );

  it("does not turn rider availability off when switching to Rider", async () => {
    const { service, transaction } = createService();

    await service.switchRole("user-1", "RIDER");

    expect(transaction.rider.updateMany).not.toHaveBeenCalled();
  });
});
