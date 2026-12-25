import { BackofficeService } from "../src/backoffice/backoffice.service";
import { PrismaService } from "../src/prisma/prisma.service";

describe("BackofficeService overview", () => {
  function createPrisma() {
    return {
      order: {
        count: jest.fn().mockResolvedValue(1),
        aggregate: jest
          .fn()
          .mockResolvedValueOnce({ _sum: { totalPaise: 8260 } })
          .mockResolvedValueOnce({ _sum: { commissionPaise: 650 } }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      kitchen: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "kitchen-1",
            name: "Home Kitchen",
            owner: { displayName: "Owner", phone: "+911234567890" },
          },
        ]),
      },
      rider: { count: jest.fn().mockResolvedValue(0) },
      userRole: { count: jest.fn().mockResolvedValue(0) },
    } as unknown as PrismaService;
  }

  it("includes live commission and active kitchen contacts for Admin", async () => {
    const prisma = createPrisma();
    const service = new BackofficeService(prisma);

    const overview = await service.overview(true);

    expect(overview).toMatchObject({
      platformEarningsPaise: 650,
      activeKitchens: 1,
      activeKitchenDetails: [
        {
          id: "kitchen-1",
          name: "Home Kitchen",
          owner: { displayName: "Owner", phone: "+911234567890" },
        },
      ],
    });
  });

  it("does not fetch or return Admin-only earnings and kitchen contacts for Staff", async () => {
    const prisma = createPrisma();
    const service = new BackofficeService(prisma);

    const overview = await service.overview(false);

    expect(overview).not.toHaveProperty("platformEarningsPaise");
    expect(overview).not.toHaveProperty("activeKitchenDetails");
    expect(prisma.kitchen.findMany).not.toHaveBeenCalled();
  });
});
