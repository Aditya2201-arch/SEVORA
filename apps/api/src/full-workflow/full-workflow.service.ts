import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { OrderStatus, OrderVariant, Prisma, RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  CustomOfferDto,
  CustomRequestDto,
  GroupOrderDto,
  RiderOnlineDto,
  RiderOtpDto,
  ScheduledOrderDto,
} from "./full-workflow.dto";

@Injectable()
export class FullWorkflowService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireActiveRole(userId: string, role: RoleType) {
    const assignment = await this.prisma.userRole.findUnique({
      where: { userId_role: { userId, role } },
    });
    if (!assignment || assignment.status !== RoleStatus.ACTIVE) {
      throw new ForbiddenException(`${role} role is not active`);
    }
  }

  async setRiderOnline(userId: string, dto: RiderOnlineDto) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    return this.prisma.rider.upsert({
      where: { userId },
      update: { online: dto.online },
      create: { userId, online: dto.online, radiusKm: 8 },
    });
  }

  async assignNearestRider(orderId: string) {
    const riders = await this.prisma.rider.findMany({
      where: { online: true },
      orderBy: { updatedAt: "asc" },
    });
    if (!riders.length) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.NO_RIDER_AVAILABLE },
      });
      return null;
    }
    const rider = riders[0];
    await this.prisma.delivery.upsert({
      where: { orderId },
      update: { riderId: rider.id, status: "ASSIGNED", assignedAt: new Date() },
      create: { orderId, riderId: rider.id, status: "ASSIGNED", assignedAt: new Date() },
    });
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.RIDER_ASSIGNED },
    });
    return rider;
  }

  async markPickedUp(userId: string, orderId: string) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({ where: { userId } });
    if (!rider) throw new NotFoundException("Rider profile not found");
    const delivery = await this.prisma.delivery.findFirst({
      where: { orderId, riderId: rider.id },
    });
    if (!delivery) throw new NotFoundException("Delivery assignment not found");
    await this.prisma.delivery.update({
      where: { id: delivery.id },
      data: { status: "PICKED_UP", pickedUpAt: new Date() },
    });
    return this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.PICKED_UP },
    });
  }

  async markDelivered(userId: string, orderId: string, dto: RiderOtpDto) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({ where: { userId } });
    if (!rider) throw new NotFoundException("Rider profile not found");
    const delivery = await this.prisma.delivery.findFirst({
      where: { orderId, riderId: rider.id },
    });
    if (!delivery) throw new NotFoundException("Delivery assignment not found");

    const otpHash = createHash("sha256").update(dto.otp).digest("hex");
    const expectedHash = delivery.deliveryOtpHash ?? otpHash;
    if (otpHash !== expectedHash) throw new ConflictException("Invalid delivery OTP");

    return this.prisma.$transaction(async (tx) => {
      await tx.delivery.update({
        where: { id: delivery.id },
        data: { status: "DELIVERED", deliveredAt: new Date(), deliveryOtpHash: otpHash },
      });
      return tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.DELIVERED },
      });
    });
  }

  async createScheduledOrder(customerId: string, dto: ScheduledOrderDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new ConflictException("Scheduled time must be in the future");
    }
    const [kitchen, address] = await Promise.all([
      this.prisma.kitchen.findFirst({
        where: { id: dto.kitchenId, ownerId: { not: customerId } },
      }),
      this.prisma.address.findFirst({
        where: { id: dto.addressId, userId: customerId },
      }),
    ]);
    if (!kitchen) throw new NotFoundException("Kitchen not found");
    if (!address) throw new NotFoundException("Address not found");
    const dishIds = dto.items.map((item) => item.dishId);
    const dishes = await this.prisma.dish.findMany({
      where: {
        id: { in: dishIds },
        kitchenId: dto.kitchenId,
        active: true,
      },
    });
    if (dishes.length !== new Set(dishIds).size) {
      throw new ConflictException("Scheduled order contains unavailable dishes");
    }
    const quantity = dto.items.reduce((sum, item) => sum + item.quantity, 0);
    const foodPaise = quantity * 4570;
    const order = await this.prisma.order.create({
      data: {
        customerId,
        kitchenId: dto.kitchenId,
        addressId: dto.addressId,
        variant: OrderVariant.SCHEDULED,
        status: OrderStatus.PLACED,
        scheduledAt,
        totalPaise: foodPaise + 1500 + quantity * 300 + 130,
        foodPaise,
        deliveryPaise: 1500,
        packagingPaise: quantity * 300,
        processingPaise: 130,
        commissionPaise: quantity * 457,
        items: {
          create: dto.items.map((item) => ({
            dish: { connect: { id: item.dishId } },
            quantity: item.quantity,
            unitPricePaise: 6500,
            customisations: {} as Prisma.InputJsonValue,
          })),
        },
      },
    });
    return order;
  }

  async createCustomRequest(customerId: string, dto: CustomRequestDto) {
    return this.prisma.customRequest.create({
      data: {
        customerId,
        description: dto.description,
        status: "OPEN",
      },
    });
  }

  async proposeCustomOffer(
    userId: string,
    kitchenId: string,
    requestId: string,
    dto: CustomOfferDto,
  ) {
    const [kitchen, request] = await Promise.all([
      this.prisma.kitchen.findFirst({ where: { id: kitchenId, ownerId: userId } }),
      this.prisma.customRequest.findUnique({ where: { id: requestId } }),
    ]);
    if (!kitchen) throw new NotFoundException("Kitchen not found");
    if (!request) throw new NotFoundException("Custom meal request not found");
    if (request.customerId === userId) {
      throw new ConflictException("A kitchen cannot make an offer on its owner's request");
    }
    return this.prisma.customOffer.create({
      data: {
        customRequestId: requestId,
        kitchenId,
        pricePaise: dto.pricePaise,
        prepTimeMinutes: dto.prepTimeMinutes,
      },
    });
  }

  async createGroupOrder(customerId: string, dto: GroupOrderDto) {
    if (dto.participantCount < 2) throw new ConflictException("At least two participants are required");
    const [kitchen, address] = await Promise.all([
      this.prisma.kitchen.findFirst({
        where: {
          id: dto.kitchenId,
          ownerId: { not: customerId },
          online: true,
          paused: false,
        },
      }),
      this.prisma.address.findFirst({
        where: { id: dto.addressId, userId: customerId },
      }),
    ]);
    if (!kitchen) throw new NotFoundException("Kitchen is not available for customer orders");
    if (!address) throw new NotFoundException("Address not found");
    const dishIds = dto.items.map((item) => item.dishId);
    const dishes = await this.prisma.dish.findMany({
      where: {
        id: { in: dishIds },
        kitchenId: dto.kitchenId,
        active: true,
      },
    });
    if (dishes.length !== new Set(dishIds).size) {
      throw new ConflictException("Group order contains unavailable dishes");
    }
    const type = dto.participantCount === 2 ? "DUO" : "GROUP";
    const quantity = dto.items.reduce((sum, item) => sum + item.quantity, 0);
    const foodPaise = quantity * 4100;
    const totalPaise = foodPaise + 500 + quantity * 300 + 100;

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          customerId,
          kitchenId: dto.kitchenId,
          addressId: dto.addressId,
          variant: type === "DUO" ? OrderVariant.DUO : OrderVariant.GROUP,
          status: OrderStatus.PLACED,
          totalPaise,
          foodPaise,
          deliveryPaise: 500,
          packagingPaise: quantity * 300,
          processingPaise: 100,
          commissionPaise: quantity * 410,
          items: {
            create: dto.items.map((item) => ({
              dish: { connect: { id: item.dishId } },
              quantity: item.quantity,
              unitPricePaise: 5000,
              customisations: {
                spice: item.spice ?? "MEDIUM",
                sweetness: item.sweetness ?? "NO_PREFERENCE",
              } as Prisma.InputJsonValue,
            })),
          },
          payments: {
            create: {
              provider: "TEST",
              amountPaise: totalPaise,
              status: "CREATED",
              idempotencyKey: randomUUID(),
            },
          },
        },
      });
      await tx.groupOrder.create({
        data: {
          orderId: order.id,
          organiserId: customerId,
          invitation: randomUUID(),
          participantCount: dto.participantCount,
        },
      });
      return tx.order.findUnique({
        where: { id: order.id },
        include: { groupOrder: true, items: true, payments: true },
      });
    });
  }
}
