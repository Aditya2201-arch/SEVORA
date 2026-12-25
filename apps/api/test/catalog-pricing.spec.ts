import { AuthenticatedUser } from "../src/auth/auth.decorator";
import { CatalogController } from "../src/catalog/catalog.controller";
import { PrismaService } from "../src/prisma/prisma.service";
import { PricingService } from "../src/orders/pricing.service";

describe("CatalogController customer prices", () => {
  it("returns an all-in per-serving price matching the checkout quote", async () => {
    const dish = {
      id: "dish-1",
      basePricePaise: 6500,
      kitchen: { id: "kitchen-1", name: "Home Kitchen", address: "Street" },
      customisations: [],
    };
    const prisma = {
      dish: { findMany: jest.fn().mockResolvedValue([dish]) },
    } as unknown as PrismaService;
    const controller = new CatalogController(prisma, new PricingService());

    const result = await controller.availableDishes({
      sub: "customer-1",
    } as AuthenticatedUser);

    expect(result[0]).toMatchObject({
      basePricePaise: 6500,
      customerPricePaise: 8260,
      customerDeliveryPaise: 1500,
      customerPlatformFeePaise: 100,
      customerProcessingPaise: 160,
    });
  });
});
