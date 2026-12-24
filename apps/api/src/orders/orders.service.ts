import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { OrderStatus, OrderVariant, Prisma } from "@prisma/client";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { PricingService } from "./pricing.service";
import { canTransition } from "./order-state";
import { CreateOrderDto, TestPaymentDto } from "./orders.dto";

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  async placeOrder(customerId: string, dto: CreateOrderDto) {
    const address = await this.prisma.address.findFirst({
      where: { id: dto.addressId, userId: customerId },
    });
    if (!address) throw new NotFoundException("Address not found");

    const kitchen = await this.prisma.kitchen.findFirst({
      where: { id: dto.kitchenId, ownerId: { not: customerId }, online: true, paused: false },
    });
    if (!kitchen) throw new NotFoundException("Kitchen is not currently available");

    const dishIds = dto.items.map((item) => item.dishId);
    const dishes = await this.prisma.dish.findMany({
      where: { id: { in: dishIds }, kitchenId: dto.kitchenId, active: true },
    });
    if (dishes.length !== new Set(dishIds).size) {
      throw new BadRequestException("One or more dishes are unavailable");
    }

    let quantity = 0;
    for (const item of dto.items) {
      const dish = dishes.find((candidate) => candidate.id === item.dishId);
      if (!dish) throw new BadRequestException("Dish unavailable");
      if (dish.portionsLeft < item.quantity) {
        throw new ConflictException(`Not enough portions left for ${dish.name}`);
      }
      quantity += item.quantity;

      if (item.customisations) {
        const customisations = await this.prisma.dishCustomisationOption.findMany({
          where: {
            dishId: dish.id,
            active: true,
            name: { in: Object.keys(item.customisations) },
          },
        });
        const supportedNames = new Set(customisations.map((option) => option.name));
        for (const name of Object.keys(item.customisations)) {
          if (!supportedNames.has(name)) {
            throw new BadRequestException(`Customisation "${name}" is not supported`);
          }
        }
      }
    }

    const breakdown = this.pricing.calculate("INDIVIDUAL", quantity);
    const idempotencyKey = dto.idempotencyKey ?? randomUUID();

    return this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        await tx.dish.update({
          where: { id: item.dishId },
          data: { portionsLeft: { decrement: item.quantity } },
        });
      }
      return tx.order.create({
        data: {
          customerId,
          kitchenId: dto.kitchenId,
          addressId: dto.addressId,
          variant: OrderVariant.STANDARD,
          status: OrderStatus.PLACED,
          totalPaise: breakdown.totalPaise,
          foodPaise: breakdown.foodPaise,
          deliveryPaise: breakdown.deliveryPaise,
          packagingPaise: breakdown.packagingPaise,
          processingPaise: breakdown.processingPaise,
          commissionPaise: breakdown.commissionPaise,
          items: {
            create: dto.items.map((item) => {
              const dish = dishes.find((candidate) => candidate.id === item.dishId);
              if (!dish) throw new BadRequestException("Dish unavailable");
              return {
                quantity: item.quantity,
                unitPricePaise: dish.basePricePaise,
                customisations: (item.customisations ?? {}) as Prisma.InputJsonValue,
                dish: { connect: { id: item.dishId } },
              };
            }),
          },
          payments: {
            create: {
              provider: "TEST",
              amountPaise: breakdown.totalPaise,
              status: "CREATED",
              idempotencyKey,
            },
          },
        },
        include: { items: true, payments: true, delivery: true },
      });
    });
  }

  async testPayment(customerId: string, orderId: string, dto: TestPaymentDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      include: { payments: true },
    });
    if (!order) throw new NotFoundException("Order not found");
    if (order.status !== OrderStatus.PLACED) {
      throw new ConflictException("Payment is not allowed in the current order state");
    }

    const payment = order.payments.find((candidate) => candidate.status === "CREATED");
    if (!payment) throw new ConflictException("No payable payment exists");
    const deliveryOtp = String(randomInt(100000, 1000000));
    const deliveryOtpHash = createHash("sha256").update(deliveryOtp).digest("hex");

    return this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "CONFIRMED",
          providerPaymentId: dto.providerPaymentId ?? `test_${payment.id}`,
        },
      });
      await tx.delivery.upsert({
        where: { orderId: order.id },
        update: { deliveryOtpHash },
        create: { orderId: order.id, status: "UNASSIGNED", deliveryOtpHash },
      });
      const paidOrder = await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAYMENT_CONFIRMED },
        include: { items: true, payments: true },
      });
      await tx.groupOrder.updateMany({
        where: { orderId: order.id, status: "PAYMENT_PENDING" },
        data: { status: "ORDERED" },
      });
      return { ...paidOrder, deliveryOtp };
    });
  }

  async customerOrders(customerId: string) {
    return this.prisma.order.findMany({
      where: { customerId },
      include: { items: { include: { dish: true } }, delivery: true, payments: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async customerOrderTracking(customerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      select: {
        id: true,
        status: true,
        delivery: {
          select: {
            status: true,
            rider: {
              select: {
                locations: {
                  orderBy: { recordedAt: "desc" },
                  take: 1,
                  select: { latitude: true, longitude: true, accuracyM: true, recordedAt: true },
                },
              },
            },
          },
        },
      },
    });
    if (!order) throw new NotFoundException("Order not found");

    const deliveryIsActive = order.delivery?.status === "ASSIGNED" || order.delivery?.status === "PICKED_UP";
    return {
      id: order.id,
      status: order.status,
      deliveryStatus: order.delivery?.status ?? null,
      riderLocation: deliveryIsActive ? order.delivery?.rider?.locations[0] ?? null : null,
    };
  }

  async kitchenOrders(userId: string) {
    const kitchen = await this.prisma.kitchen.findFirst({ where: { ownerId: userId } });
    if (!kitchen) throw new NotFoundException("Kitchen not found");
    return this.prisma.order.findMany({
      where: { kitchenId: kitchen.id },
      include: { items: { include: { dish: true } }, customer: true, address: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async acceptOrder(userId: string, orderId: string) {
    return this.transitionKitchenOrder(userId, orderId, OrderStatus.KITCHEN_ACCEPTED);
  }

  async rejectOrder(userId: string, orderId: string) {
    return this.transitionKitchenOrder(userId, orderId, OrderStatus.KITCHEN_REJECTED);
  }

  private async transitionKitchenOrder(
    userId: string,
    orderId: string,
    target: OrderStatus,
  ) {
    const kitchen = await this.prisma.kitchen.findFirst({ where: { ownerId: userId } });
    if (!kitchen) throw new NotFoundException("Kitchen not found");
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, kitchenId: kitchen.id },
    });
    if (!order) throw new NotFoundException("Order not found");
    if (!canTransition(order.status, target)) {
      throw new ConflictException(`Cannot transition ${order.status} to ${target}`);
    }
    return this.prisma.order.update({
      where: { id: order.id },
      data: { status: target },
      include: { items: true },
    });
  }
}
