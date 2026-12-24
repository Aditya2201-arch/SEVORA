import { JwtService } from "@nestjs/jwt";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import { RolesService } from "../src/roles/roles.service";

describe("RolesService.switchRole", () => {
  const createService = () => {
    const user = {
      update: jest.fn().mockResolvedValue({ id: "user-1" }),
      findUnique: jest.fn().mockResolvedValue({
        id: "user-1",
        phone: "+919876543210",
        displayName: "Aditi",
        activeRole: RoleType.CUSTOMER,
        roles: [],
      }),
    };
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
      user,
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

    return { service: new RolesService(prisma, jwt), transaction, user };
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

  it("keeps kitchen availability when switching to Rider", async () => {
    const { service, transaction } = createService();

    await service.switchRole("user-1", "RIDER");

    expect(transaction.kitchen.updateMany).not.toHaveBeenCalled();
  });

  it("turns kitchen availability off when switching to Customer", async () => {
    const { service, transaction } = createService();

    await service.switchRole("user-1", "CUSTOMER");

    expect(transaction.kitchen.updateMany).toHaveBeenCalledWith({
      where: { ownerId: "user-1" },
      data: { online: false },
    });
  });

  it("trims and saves the signed-in user's name", async () => {
    const { service, user } = createService();

    await expect(service.updateProfile("user-1", "  Aditi  ")).resolves.toMatchObject({
      displayName: "Aditi",
    });
    expect(user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { displayName: "Aditi" },
    });
  });
});
