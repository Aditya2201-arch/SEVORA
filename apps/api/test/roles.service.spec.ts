import { JwtService } from "@nestjs/jwt";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import { RolesService } from "../src/roles/roles.service";

describe("RolesService.switchRole", () => {
  const createService = () => {
    const refreshSessionFindFirst = jest.fn().mockResolvedValue({ activeRole: RoleType.KITCHEN });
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
      refreshSession: {
        findFirst: jest.fn().mockResolvedValue({ activeRole: RoleType.KITCHEN }),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn().mockResolvedValue({}),
      },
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
      refreshSession: {
        findFirst: refreshSessionFindFirst,
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction),
      ),
    } as unknown as PrismaService;
    const jwt = {
      signAsync: jest.fn().mockResolvedValue("access-token"),
    } as unknown as JwtService;

    return { service: new RolesService(prisma, jwt), transaction, user, refreshSessionFindFirst };
  };

  it.each(["CUSTOMER", "KITCHEN"] as const)(
    "turns rider availability off when switching from Rider to %s",
    async (role) => {
      const { service, transaction } = createService();

      await service.switchRole("user-1", role, undefined, RoleType.RIDER);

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

    await service.switchRole("user-1", "CUSTOMER", undefined, RoleType.KITCHEN);

    expect(transaction.kitchen.updateMany).toHaveBeenCalledWith({
      where: { ownerId: "user-1" },
      data: { online: false },
    });
  });

  it("keeps kitchen availability when another session remains in Kitchen mode", async () => {
    const { service, transaction } = createService();
    transaction.refreshSession.count.mockResolvedValue(1);

    await service.switchRole("user-1", "CUSTOMER", "kitchen-session", RoleType.KITCHEN);

    expect(transaction.refreshSession.update).toHaveBeenCalledWith({
      where: { id: "kitchen-session" },
      data: { activeRole: RoleType.CUSTOMER },
    });
    expect(transaction.kitchen.updateMany).not.toHaveBeenCalled();
  });

  it("reports the active role from this refresh session instead of the user-wide role", async () => {
    const { service, refreshSessionFindFirst } = createService();
    refreshSessionFindFirst.mockResolvedValue({ activeRole: RoleType.KITCHEN });

    await expect(service.me("user-1", "kitchen-session")).resolves.toMatchObject({
      activeRole: RoleType.KITCHEN,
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
