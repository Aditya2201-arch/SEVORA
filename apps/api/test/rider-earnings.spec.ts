import { createHash } from "node:crypto";
import { PrismaService } from "../src/prisma/prisma.service";
import { FullWorkflowService } from "../src/full-workflow/full-workflow.service";
import { PricingService } from "../src/orders/pricing.service";

describe("FullWorkflowService delivery completion", () => {
  it("clears the used OTP hash and returns the customer's delivery charge", async () => {
    const otp = "123456";
    const deliveryHash = createHash("sha256").update(otp).digest("hex");
    const tx = {
      delivery: { update: jest.fn().mockResolvedValue({}) },
      order: {
        update: jest.fn().mockResolvedValue({
          id: "order-1",
          status: "DELIVERED",
          deliveryPaise: 3000,
        }),
      },
    };
    const prisma = {
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE" }),
      },
      rider: { findUnique: jest.fn().mockResolvedValue({ id: "rider-1" }) },
      delivery: {
        findFirst: jest.fn().mockResolvedValue({
          id: "delivery-1",
          status: "PICKED_UP",
          deliveryOtpHash: deliveryHash,
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    } as unknown as PrismaService;
    const service = new FullWorkflowService(prisma, new PricingService());

    const result = await service.markDelivered("user-1", "order-1", { otp });

    expect(tx.delivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "DELIVERED",
          deliveryOtpHash: null,
        }),
      }),
    );
    expect(result).toMatchObject({ status: "DELIVERED", deliveryPaise: 3000 });
  });
});

describe("FullWorkflowService rider availability", () => {
  it("keeps preparing orders available and reports the persisted delivery charge", async () => {
    const findMany = jest.fn().mockResolvedValue([{
      id: "order-1",
      status: "PREPARING",
      totalPaise: 12500,
      deliveryPaise: 2700,
      createdAt: new Date("2026-01-01T10:00:00.000Z"),
      kitchen: { name: "Home Kitchen", address: "Main Road", latitude: null, longitude: null },
      items: [{ quantity: 2, dish: { name: "Thali" } }],
    }]);
    const prisma = {
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE" }),
      },
      rider: {
        findUnique: jest.fn().mockResolvedValue({ id: "rider-1", online: true, locations: [] }),
      },
      order: { findMany },
      delivery: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    } as unknown as PrismaService;
    const service = new FullWorkflowService(prisma, new PricingService());

    await expect(service.riderDashboard("user-1")).resolves.toMatchObject({
      availableJobs: [{ id: "order-1", deliveryPaise: 2700 }],
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: { in: ["KITCHEN_ACCEPTED", "PREPARING"] },
      }),
    }));
  });

  it("atomically lets a rider claim an order that entered preparation", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const upsert = jest.fn().mockResolvedValue({
      id: "delivery-1",
      orderId: "order-1",
      status: "ASSIGNED",
      assignedAt: new Date("2026-01-01T10:00:00.000Z"),
    });
    const tx = {
      order: { updateMany },
      delivery: { upsert },
    };
    const prisma = {
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE" }),
      },
      rider: {
        findUnique: jest.fn().mockResolvedValue({ id: "rider-1", online: true }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    } as unknown as PrismaService;
    const service = new FullWorkflowService(prisma, new PricingService());

    await service.acceptDelivery("user-1", "order-1");

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        status: { in: ["KITCHEN_ACCEPTED", "PREPARING"] },
      },
      data: { status: "RIDER_ASSIGNED" },
    });
    expect(upsert).toHaveBeenCalled();
  });
});
