import { Injectable } from "@nestjs/common";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class BackofficeService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [ordersToday, activeKitchens, onlineRiders, gross, pendingApprovals, recentOrders] =
      await Promise.all([
        this.prisma.order.count({ where: { createdAt: { gte: today } } }),
        this.prisma.kitchen.count({ where: { online: true, paused: false } }),
        this.prisma.rider.count({ where: { online: true } }),
        this.prisma.order.aggregate({
          where: { createdAt: { gte: today } },
          _sum: { totalPaise: true },
        }),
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
    };
  }
}
