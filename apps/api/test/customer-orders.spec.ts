import { ConflictException, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service";
import { OrdersService } from "../src/orders/orders.service";
import { PricingService } from "../src/orders/pricing.service";

describe("OrdersService customer order details", () => {
  it("returns rider contact and location without exposing the stored OTP hash", async () => {
    const location = {
      latitude: 30.1,
      longitude: 78.8,
      accuracyM: 12,
      recordedAt: new Date("2026-01-01T10:00:00.000Z"),
    };
    const findMany = jest.fn().mockResolvedValue([{
      id: "order-1",
      status: "PICKED_UP",
      totalPaise: 7000,
      kitchen: { name: "Home Kitchen" },
      items: [{ quantity: 1, unitPricePaise: 5000, dish: { name: "Dal Chawal" } }],
      delivery: {
        status: "PICKED_UP",
        deliveryOtpHash: "must-not-be-returned",
        rider: { user: { displayName: "Ravi", phone: "+919876543210" }, locations: [location] },
      },
    }]);
    const prisma = { order: { findMany } } as unknown as PrismaService;
    const service = new OrdersService(prisma, new PricingService());

    const result = await service.customerOrders("customer-1");

    expect(result[0]).toMatchObject({
      deliveryStatus: "PICKED_UP",
      riderLocation: location,
      deliveryPartner: { name: "Ravi", phone: "+919876543210" },
    });
    expect(JSON.stringify(result)).not.toContain("deliveryOtpHash");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { customerId: "customer-1" } }));
  });

  it("reissues a delivery code only for the order owner and while delivery is active", async () => {
    const order = {
      id: "order-1",
      customerId: "customer-1",
      status: "PAYMENT_CONFIRMED",
      delivery: { id: "delivery-1", status: "ASSIGNED" },
    };
    const findFirst = jest.fn().mockResolvedValue(order);
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      order: { findFirst },
      delivery: { update },
    } as unknown as PrismaService;
    const service = new OrdersService(prisma, new PricingService());

    const result = await service.customerDeliveryCode("customer-1", "order-1");

    expect(result.deliveryOtp).toMatch(/^\d{6}$/);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "delivery-1" },
      data: { deliveryOtpHash: expect.any(String) },
    }));
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "order-1", customerId: "customer-1" },
    }));
  });

  it("does not issue a code for another customer's order", async () => {
    const prisma = {
      order: { findFirst: jest.fn().mockResolvedValue(null) },
      delivery: { update: jest.fn() },
    } as unknown as PrismaService;
    const service = new OrdersService(prisma, new PricingService());

    await expect(service.customerDeliveryCode("customer-2", "order-1"))
      .rejects.toBeInstanceOf(NotFoundException);
    await expect(service.customerDeliveryCode("customer-1", "order-1"))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it("does not reissue codes after delivery", async () => {
    const prisma = {
      order: {
        findFirst: jest.fn().mockResolvedValue({
          id: "order-1",
          status: "DELIVERED",
          delivery: { id: "delivery-1", status: "DELIVERED" },
        }),
      },
      delivery: { update: jest.fn() },
    } as unknown as PrismaService;
    const service = new OrdersService(prisma, new PricingService());

    await expect(service.customerDeliveryCode("customer-1", "order-1"))
      .rejects.toBeInstanceOf(ConflictException);
  });
});
