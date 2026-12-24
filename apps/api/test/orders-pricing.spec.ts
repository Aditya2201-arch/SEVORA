import { ConflictException } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service";
import { CreateOrderDto } from "../src/orders/orders.dto";
import { OrdersService } from "../src/orders/orders.service";
import { PricingService } from "../src/orders/pricing.service";

describe("OrdersService.placeOrder pricing and stock", () => {
  const dish = {
    id: "dish-1",
    kitchenId: "kitchen-1",
    name: "Dal Chawal",
    basePricePaise: 5000,
    portionsLeft: 5,
    active: true,
  };
  const address = { id: "address-1", latitude: 30, longitude: 78 };
  const kitchen = { id: "kitchen-1", latitude: 30, longitude: 78 };

  function createService(portionsLeft = dish.portionsLeft) {
    const tx = {
      dish: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      order: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve(data)) },
    };
    const prisma = {
      address: { findFirst: jest.fn().mockResolvedValue(address) },
      kitchen: { findFirst: jest.fn().mockResolvedValue(kitchen) },
      dish: { findMany: jest.fn().mockResolvedValue([{ ...dish, portionsLeft }]) },
      $transaction: jest.fn((callback) => callback(tx)),
    } as unknown as PrismaService;
    return { service: new OrdersService(prisma, new PricingService()), tx, prisma };
  }

  const orderRequest = (items: CreateOrderDto["items"]): CreateOrderDto => ({
    kitchenId: "kitchen-1",
    addressId: "address-1",
    items,
  });

  it("uses the listed menu price and returns the complete distance-based fee breakdown", async () => {
    const { service, tx } = createService();
    await service.placeOrder("customer-1", orderRequest([{ dishId: "dish-1", quantity: 2 }]));

    expect(tx.order.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        foodPaise: 10000,
        deliveryPaise: 1500,
        platformFeePaise: 100,
        packagingPaise: 0,
        processingPaise: 230,
        totalPaise: 11830,
      }),
    }));
    expect(tx.dish.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ portionsLeft: { gte: 2 } }),
    }));
  });

  it("counts duplicate dish lines together before accepting the order", async () => {
    const { service, tx } = createService(5);
    await expect(service.placeOrder("customer-1", orderRequest([
      { dishId: "dish-1", quantity: 3 },
      { dishId: "dish-1", quantity: 3 },
    ]))).rejects.toBeInstanceOf(ConflictException);
    expect(tx.order.create).not.toHaveBeenCalled();
  });
});
