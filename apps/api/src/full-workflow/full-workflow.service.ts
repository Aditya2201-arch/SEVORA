import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { OrderStatus, OrderVariant, Prisma, RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PricingService } from "../orders/pricing.service";
import {
  CustomOfferDto,
  CustomRequestDto,
  GroupItemsDto,
  GroupOrderItemInput,
  GroupOrderDto,
  RiderLocationDto,
  RiderOnlineDto,
  RiderOtpDto,
  ScheduledOrderDto,
} from "./full-workflow.dto";

const RIDER_ELIGIBLE_ORDER_STATUSES = [
  OrderStatus.KITCHEN_ACCEPTED,
  OrderStatus.PREPARING,
] as const;

function parseGroupItems(value: unknown): GroupOrderItemInput[] {
  if (!Array.isArray(value)) throw new BadRequestException("Group order items are invalid");
  return value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new BadRequestException("Group order items are invalid");
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item.dishId !== "string"
      || typeof item.quantity !== "number"
      || !Number.isSafeInteger(item.quantity)
      || item.quantity < 1
      || item.quantity > 20
      || (item.spice !== undefined && typeof item.spice !== "string")
      || (item.sweetness !== undefined && typeof item.sweetness !== "string")
    ) {
      throw new BadRequestException("Group order items are invalid");
    }
    return {
      dishId: item.dishId,
      quantity: item.quantity,
      ...(typeof item.spice === "string" ? { spice: item.spice } : {}),
      ...(typeof item.sweetness === "string" ? { sweetness: item.sweetness } : {}),
    };
  });
}

function groupItemsToJson(items: GroupOrderItemInput[]): Prisma.InputJsonArray {
  return items.map((item) => {
    const jsonItem: Prisma.InputJsonObject = {
      dishId: item.dishId,
      quantity: item.quantity,
      ...(item.spice ? { spice: item.spice } : {}),
      ...(item.sweetness ? { sweetness: item.sweetness } : {}),
    };
    return jsonItem;
  });
}

@Injectable()
export class FullWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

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

  async riderDashboard(userId: string) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({
      where: { userId },
      include: { locations: { orderBy: { recordedAt: "desc" }, take: 1 } },
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (!rider) {
      return { rider: null, currentLocation: null, availableJobs: [], deliveries: [], completedToday: 0 };
    }

    const [availableOrders, assignedDeliveries, completedToday] = await Promise.all([
      rider.online
        ? this.prisma.order.findMany({
          where: {
            status: { in: [...RIDER_ELIGIBLE_ORDER_STATUSES] },
            OR: [
              { delivery: { is: null } },
              { delivery: { is: { riderId: null } } },
            ],
          },
          include: {
            kitchen: { select: { name: true, address: true, latitude: true, longitude: true } },
            items: { include: { dish: { select: { name: true } } } },
          },
          orderBy: { createdAt: "asc" },
        })
        : Promise.resolve([]),
      this.prisma.delivery.findMany({
        where: { riderId: rider.id, status: { in: ["ASSIGNED", "PICKED_UP"] } },
        include: {
          order: {
            include: {
              kitchen: { select: { name: true, address: true, latitude: true, longitude: true } },
              address: { select: { line1: true, city: true, state: true, postalCode: true, latitude: true, longitude: true } },
              customer: { select: { displayName: true, phone: true } },
              items: { include: { dish: { select: { name: true } } } },
            },
          },
        },
        orderBy: { assignedAt: "asc" },
      }),
      this.prisma.delivery.count({
        where: { riderId: rider.id, status: "DELIVERED", deliveredAt: { gte: today } },
      }),
    ]);

    return {
      rider: { id: rider.id, online: rider.online, radiusKm: rider.radiusKm },
      currentLocation: rider.locations[0] ?? null,
      completedToday,
      availableJobs: availableOrders.map((order) => ({
        id: order.id,
        status: order.status,
        totalPaise: order.totalPaise,
        deliveryPaise: order.deliveryPaise,
        createdAt: order.createdAt,
        kitchen: order.kitchen,
        items: order.items.map((item) => ({ name: item.dish.name, quantity: item.quantity })),
      })),
      deliveries: assignedDeliveries.map((delivery) => ({
        id: delivery.order.id,
        status: delivery.order.status,
        deliveryStatus: delivery.status,
        totalPaise: delivery.order.totalPaise,
        deliveryPaise: delivery.order.deliveryPaise,
        kitchen: delivery.order.kitchen,
        address: delivery.order.address,
        customer: delivery.order.customer,
        items: delivery.order.items.map((item) => ({ name: item.dish.name, quantity: item.quantity })),
      })),
    };
  }

  async updateRiderLocation(userId: string, dto: RiderLocationDto) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({ where: { userId } });
    if (!rider || !rider.online) {
      throw new ConflictException("Go online before sharing your location");
    }
    return this.prisma.riderLocation.create({
      data: {
        riderId: rider.id,
        latitude: dto.latitude,
        longitude: dto.longitude,
        ...(dto.accuracyM === undefined ? {} : { accuracyM: dto.accuracyM }),
      },
      select: { latitude: true, longitude: true, accuracyM: true, recordedAt: true },
    });
  }

  async acceptDelivery(userId: string, orderId: string) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({ where: { userId } });
    if (!rider || !rider.online) throw new ConflictException("Go online before accepting a delivery");

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: { in: [...RIDER_ELIGIBLE_ORDER_STATUSES] } },
        data: { status: OrderStatus.RIDER_ASSIGNED },
      });
      if (claimed.count !== 1) {
        throw new ConflictException("This delivery is no longer available");
      }
      return tx.delivery.upsert({
        where: { orderId },
        update: { riderId: rider.id, status: "ASSIGNED", assignedAt: new Date() },
        create: { orderId, riderId: rider.id, status: "ASSIGNED", assignedAt: new Date() },
        select: { id: true, orderId: true, status: true, assignedAt: true },
      });
    });
  }

  async rejectDelivery(userId: string, orderId: string) {
    await this.requireActiveRole(userId, RoleType.RIDER);
    const rider = await this.prisma.rider.findUnique({ where: { userId } });
    if (!rider) throw new NotFoundException("Rider profile not found");
    return this.prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findFirst({
        where: { orderId, riderId: rider.id, status: "ASSIGNED" },
      });
      if (!delivery) throw new NotFoundException("Assigned delivery not found");
      await tx.delivery.update({
        where: { id: delivery.id },
        data: { riderId: null, status: "UNASSIGNED", assignedAt: null },
      });
      return tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.KITCHEN_ACCEPTED },
        select: { id: true, status: true },
      });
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
    if (delivery.status !== "ASSIGNED") {
      throw new ConflictException("This delivery is not ready for pickup");
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.delivery.update({
        where: { id: delivery.id },
        data: { status: "PICKED_UP", pickedUpAt: new Date() },
      });
      return tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.PICKED_UP },
      });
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

    if (delivery.status !== "PICKED_UP") {
      throw new ConflictException("Pick up the order before completing delivery");
    }
    const otpHash = createHash("sha256").update(dto.otp).digest("hex");
    if (!delivery.deliveryOtpHash || otpHash !== delivery.deliveryOtpHash) {
      throw new ConflictException("Invalid delivery OTP");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.delivery.update({
        where: { id: delivery.id },
        data: { status: "DELIVERED", deliveredAt: new Date(), deliveryOtpHash: null },
      });
      return tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.DELIVERED },
        select: { id: true, status: true, deliveryPaise: true },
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
    if (dto.items.length === 0) throw new BadRequestException("Add at least one dish to the scheduled order");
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
    for (const item of dto.items) {
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
        throw new BadRequestException("Dish quantities must be positive whole numbers");
      }
    }
    const priceLines = dto.items.map((item) => {
      const dish = dishes.find((entry) => entry.id === item.dishId);
      if (!dish) throw new ConflictException("Scheduled dish is no longer available");
      return { foodPaise: dish.basePricePaise, quantity: item.quantity };
    });
    const breakdown = this.pricing.calculateDeliveryOrder(priceLines, 3);
    return this.prisma.order.create({
      data: {
        customerId,
        kitchenId: dto.kitchenId,
        addressId: dto.addressId,
        variant: OrderVariant.SCHEDULED,
        status: OrderStatus.PLACED,
        scheduledAt,
        totalPaise: breakdown.totalPaise,
        foodPaise: breakdown.foodPaise,
        deliveryPaise: breakdown.deliveryPaise,
        platformFeePaise: breakdown.platformFeePaise,
        packagingPaise: breakdown.packagingPaise,
        processingPaise: breakdown.processingPaise,
        commissionPaise: breakdown.commissionPaise,
        items: {
          create: dto.items.map((item) => {
            const dish = dishes.find((entry) => entry.id === item.dishId);
            if (!dish) throw new ConflictException("Scheduled dish is no longer available");
            return {
              dish: { connect: { id: item.dishId } },
              quantity: item.quantity,
              unitPricePaise: dish.basePricePaise,
              customisations: {} as Prisma.InputJsonValue,
            };
          }),
        },
        payments: {
          create: {
            provider: "TEST",
            amountPaise: breakdown.totalPaise,
            status: "CREATED",
            idempotencyKey: randomUUID(),
          },
        },
      },
    });
  }

  async createCustomRequest(customerId: string, dto: CustomRequestDto) {
    return this.prisma.customRequest.create({
      data: {
        customerId,
        description: dto.description,
        kitchenIds: dto.kitchenIds ?? [],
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
    if (dto.participantCount < 2 || dto.participantCount > 20) {
      throw new BadRequestException("Group orders must include 2 to 20 people");
    }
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
    return this.prisma.groupOrder.create({
      data: {
        organiserId: customerId,
        invitation: randomUUID(),
        participantCount: dto.participantCount,
        kitchenId: dto.kitchenId,
        addressId: dto.addressId,
      },
      include: { kitchen: { select: { id: true, name: true } } },
    });
  }

  async getGroupOrder(userId: string, invitation: string) {
    const group = await this.prisma.groupOrder.findUnique({
      where: { invitation },
      include: {
        kitchen: {
          select: {
            id: true,
            name: true,
            dishes: {
              where: { active: true },
              select: {
                id: true,
                name: true,
                dishType: true,
                basePricePaise: true,
                portionsLeft: true,
                prepTimeMinutes: true,
              },
            },
          },
        },
        participants: {
          orderBy: { joinedAt: "asc" },
          select: { id: true, userId: true, displayName: true, items: true, joinedAt: true },
        },
        order: { select: { id: true, status: true, totalPaise: true } },
      },
    });
    if (!group) throw new NotFoundException("Group invitation not found");

    const isOrganizer = group.organiserId === userId;
    const participant = group.participants.find((entry) => entry.userId === userId);
    return {
      ...group,
      groupDeliveryPaise: this.pricing.calculateGroupDeliveryPaise(group.participantCount),
      kitchen: {
        ...group.kitchen,
        dishes: group.kitchen.dishes.map((dish) => {
          const quote = this.pricing.calculateDishPrice(dish.basePricePaise, 3);
          return {
            ...dish,
            customerPricePaise: quote.totalPaise,
            customerDeliveryPaise: quote.deliveryPaise,
            customerPlatformFeePaise: quote.platformFeePaise,
            customerProcessingPaise: quote.processingPaise,
          };
        }),
      },
      isOrganizer,
      hasJoined: isOrganizer || Boolean(participant),
      currentUserItems: isOrganizer
        ? parseGroupItems(group.items)
        : participant
          ? parseGroupItems(participant.items)
          : [],
    };
  }

  async joinGroupOrder(userId: string, invitation: string, displayName?: string) {
    const group = await this.prisma.groupOrder.findUnique({
      where: { invitation },
      include: { participants: { select: { userId: true } } },
    });
    if (!group) throw new NotFoundException("Group invitation not found");
    if (group.status !== "COLLECTING") throw new ConflictException("This group order is no longer collecting items");
    if (group.organiserId !== userId && !group.participants.some((participant) => participant.userId === userId)) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { displayName: true },
      });
      await this.prisma.$transaction(async (tx) => {
        const capacity = await tx.groupOrder.updateMany({
          where: {
            id: group.id,
            status: "COLLECTING",
            joinedCount: { lt: group.participantCount },
          },
          data: { joinedCount: { increment: 1 } },
        });
        if (capacity.count !== 1) throw new ConflictException("This group order is full");
        await tx.groupParticipant.create({
          data: {
            groupOrderId: group.id,
            userId,
            displayName: displayName?.trim() || user?.displayName || "Guest",
          },
        });
      });
    }
    return this.getGroupOrder(userId, invitation);
  }

  async saveGroupOrderItems(userId: string, invitation: string, dto: GroupItemsDto) {
    const group = await this.prisma.groupOrder.findUnique({
      where: { invitation },
      include: { participants: { select: { id: true, userId: true } } },
    });
    if (!group) throw new NotFoundException("Group invitation not found");
    if (group.status !== "COLLECTING") throw new ConflictException("This group order is no longer collecting items");
    if (!Array.isArray(dto.items)) throw new BadRequestException("Provide a list of dishes");

    const items = parseGroupItems(dto.items);
    const dishIds = [...new Set(items.map((item) => item.dishId))];
    const dishes = dishIds.length
      ? await this.prisma.dish.findMany({
        where: { id: { in: dishIds }, kitchenId: group.kitchenId, active: true },
        select: { id: true, portionsLeft: true },
      })
      : [];
    if (dishes.length !== dishIds.length) throw new ConflictException("Group order contains unavailable dishes");
    const dishById = new Map(dishes.map((dish) => [dish.id, dish]));
    for (const item of items) {
      const dish = dishById.get(item.dishId);
      if (!dish || dish.portionsLeft < item.quantity) {
        throw new ConflictException("A dish does not have enough portions available");
      }
    }

    if (group.organiserId === userId) {
      await this.prisma.groupOrder.update({
        where: { id: group.id },
        data: { items: groupItemsToJson(items) },
      });
    } else {
      const participant = group.participants.find((entry) => entry.userId === userId);
      if (!participant) throw new ForbiddenException("Join this group before adding dishes");
      await this.prisma.groupParticipant.update({
        where: { id: participant.id },
        data: { items: groupItemsToJson(items) },
      });
    }
    return this.getGroupOrder(userId, invitation);
  }

  async checkoutGroupOrder(userId: string, invitation: string) {
    const group = await this.prisma.groupOrder.findUnique({
      where: { invitation },
      include: { participants: { select: { items: true } } },
    });
    if (!group) throw new NotFoundException("Group invitation not found");
    if (group.organiserId !== userId) throw new ForbiddenException("Only the organiser can pay for this group order");
    if (group.status !== "COLLECTING" || group.orderId) {
      throw new ConflictException("This group order has already been checked out");
    }

    const items = [
      ...parseGroupItems(group.items),
      ...group.participants.flatMap((participant) => parseGroupItems(participant.items)),
    ];
    if (items.length === 0) throw new BadRequestException("Add dishes before checking out");
    const requestedByDish = new Map<string, number>();
    for (const item of items) {
      requestedByDish.set(item.dishId, (requestedByDish.get(item.dishId) ?? 0) + item.quantity);
    }
    const [kitchen, address, dishes] = await Promise.all([
      this.prisma.kitchen.findFirst({
        where: { id: group.kitchenId, online: true, paused: false },
        select: { id: true },
      }),
      this.prisma.address.findFirst({
        where: { id: group.addressId, userId },
        select: { id: true },
      }),
      this.prisma.dish.findMany({
        where: { id: { in: [...requestedByDish.keys()] }, kitchenId: group.kitchenId, active: true },
        select: { id: true, portionsLeft: true, basePricePaise: true },
      }),
    ]);
    if (!kitchen) throw new ConflictException("The selected kitchen is currently unavailable");
    if (!address) throw new ConflictException("The organiser's delivery address is no longer available");
    if (dishes.length !== requestedByDish.size) throw new ConflictException("Group order contains unavailable dishes");
    for (const [dishId, requested] of requestedByDish) {
      const dish = dishes.find((entry) => entry.id === dishId);
      if (!dish || dish.portionsLeft < requested) {
        throw new ConflictException("Group order exceeds the remaining portions");
      }
    }

    const dishById = new Map(dishes.map((dish) => [dish.id, dish]));
    const priceLines = items.map((item) => {
      const dish = dishById.get(item.dishId);
      if (!dish) throw new ConflictException("Group order contains unavailable dishes");
      return { foodPaise: dish.basePricePaise, quantity: item.quantity };
    });
    const breakdown = this.pricing.calculateGroupDeliveryOrder(priceLines, 3, group.participantCount);
    return this.prisma.$transaction(async (tx) => {
      for (const [dishId, requested] of requestedByDish) {
        const updated = await tx.dish.updateMany({
          where: { id: dishId, portionsLeft: { gte: requested } },
          data: { portionsLeft: { decrement: requested } },
        });
        if (updated.count !== 1) throw new ConflictException("Group dish portions changed; try again");
      }
      const order = await tx.order.create({
        data: {
          customerId: userId,
          kitchenId: group.kitchenId,
          addressId: group.addressId,
          variant: group.participantCount === 2 ? OrderVariant.DUO : OrderVariant.GROUP,
          status: OrderStatus.PLACED,
          totalPaise: breakdown.totalPaise,
          foodPaise: breakdown.foodPaise,
          deliveryPaise: breakdown.deliveryPaise,
          platformFeePaise: breakdown.platformFeePaise,
          packagingPaise: breakdown.packagingPaise,
          processingPaise: breakdown.processingPaise,
          commissionPaise: breakdown.commissionPaise,
          items: {
            create: items.map((item) => {
              const dish = dishById.get(item.dishId);
              if (!dish) throw new ConflictException("Group order contains unavailable dishes");
              return {
                dish: { connect: { id: item.dishId } },
                quantity: item.quantity,
                unitPricePaise: dish.basePricePaise,
                customisations: {
                  spice: item.spice ?? "MEDIUM",
                  sweetness: item.sweetness ?? "NO_PREFERENCE",
                } as Prisma.InputJsonValue,
              };
            }),
          },
          payments: {
            create: {
              provider: "TEST",
              amountPaise: breakdown.totalPaise,
              status: "CREATED",
              idempotencyKey: randomUUID(),
            },
          },
        },
      });
      await tx.groupOrder.update({
        where: { id: group.id },
        data: { orderId: order.id, status: "PAYMENT_PENDING" },
      });
      return tx.order.findUnique({
        where: { id: order.id },
        include: { groupOrder: true, items: true, payments: true },
      });
    });
  }
}
