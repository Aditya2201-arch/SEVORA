import { Injectable } from "@nestjs/common";
import { OrderStatus, RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class BackofficeService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(includeAdminData = false) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      ordersToday,
      activeKitchens,
      onlineRiders,
      gross,
      platformEarnings,
      activeKitchenDetails,
      pendingApprovals,
      recentOrders,
    ] =
      await Promise.all([
        this.prisma.order.count({ where: { createdAt: { gte: today } } }),
        this.prisma.kitchen.count({ where: { online: true, paused: false } }),
        this.prisma.rider.count({ where: { online: true } }),
        this.prisma.order.aggregate({
          where: { createdAt: { gte: today } },
          _sum: { totalPaise: true },
        }),
        includeAdminData
          ? this.prisma.order.aggregate({
            where: {
              status: {
                notIn: [
                  OrderStatus.PLACED,
                  OrderStatus.KITCHEN_REJECTED,
                  OrderStatus.CANCELLED,
                  OrderStatus.REFUNDED,
                  OrderStatus.FAILED_DELIVERY,
                ],
              },
            },
            _sum: { commissionPaise: true },
          })
          : Promise.resolve(null),
        includeAdminData
          ? this.prisma.kitchen.findMany({
            where: { online: true, paused: false },
            select: {
              id: true,
              name: true,
              owner: { select: { displayName: true, phone: true } },
            },
            orderBy: { name: "asc" },
          })
          : Promise.resolve([]),
        this.prisma.userRole.count({
          where: {
            status: RoleStatus.PENDING,
            role: { in: [RoleType.KITCHEN, RoleType.RIDER] },
          },
        }),
        this.prisma.order.findMany({
          take: 25,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            totalPaise: true,
            createdAt: true,
            customer: { select: { phone: true, displayName: true } },
            kitchen: { select: { name: true } },
            items: {
              select: {
                quantity: true,
                dish: { select: { name: true } },
              },
            },
          },
        }),
      ]);

    return {
      ordersToday,
      activeKitchens,
      onlineRiders,
      grossTodayPaise: gross._sum.totalPaise ?? 0,
      pendingApprovals,
      recentOrders,
      ...(includeAdminData
        ? {
          platformEarningsPaise: platformEarnings?._sum.commissionPaise ?? 0,
          activeKitchenDetails,
        }
        : {}),
    };
  }
}
