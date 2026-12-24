import { NotFoundException } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service";
import { OrdersService } from "../src/orders/orders.service";
import { PricingService } from "../src/orders/pricing.service";

describe("OrdersService.customerOrderTracking", () => {
  const riderLocation = {
    latitude: 30.1,
    longitude: 78.8,
    accuracyM: 12,
    recordedAt: new Date("2026-01-01T10:00:00.000Z"),
  };

  function createService(order: unknown) {
    const findFirst = jest.fn().mockResolvedValue(order);
    const prisma = { order: { findFirst } } as unknown as PrismaService;
    return { service: new OrdersService(prisma, new PricingService()), findFirst };
  }

  it("returns the latest rider location only for the order's customer during an active delivery", async () => {
    const { service, findFirst } = createService({
      id: "order-1",
      status: "PICKED_UP",
      delivery: {
        status: "PICKED_UP",
        rider: {
          user: { displayName: "Ravi", phone: "+919876543210" },
          locations: [riderLocation],
        },
      },
    });

    await expect(service.customerOrderTracking("customer-1", "order-1")).resolves.toEqual({
      id: "order-1",
      status: "PICKED_UP",
      deliveryStatus: "PICKED_UP",
      riderLocation,
      deliveryPartner: { name: "Ravi", phone: "+919876543210" },
    });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "order-1", customerId: "customer-1" },
    }));
  });

  it("does not share a rider location after delivery is complete", async () => {
    const { service } = createService({
      id: "order-1",
      status: "DELIVERED",
      delivery: {
        status: "DELIVERED",
        rider: {
          user: { displayName: "Ravi", phone: "+919876543210" },
          locations: [riderLocation],
        },
      },
    });

    await expect(service.customerOrderTracking("customer-1", "order-1")).resolves.toMatchObject({
      deliveryStatus: "DELIVERED",
      riderLocation: null,
      deliveryPartner: null,
    });
  });

  it("does not expose orders belonging to another customer", async () => {
    const { service } = createService(null);

    await expect(service.customerOrderTracking("customer-2", "order-1"))
      .rejects.toBeInstanceOf(NotFoundException);
  });
});
