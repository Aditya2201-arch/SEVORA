import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PrismaService } from "../prisma/prisma.service";

@Controller("catalog")
@UseGuards(JwtAuthGuard)
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("dishes")
  availableDishes() {
    return this.prisma.dish.findMany({
      where: {
        active: true,
        portionsLeft: { gt: 0 },
        kitchen: { online: true, paused: false },
      },
      include: {
        kitchen: { select: { id: true, name: true, address: true } },
        customisations: { where: { active: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  @Get("kitchens/:kitchenId/dishes")
  kitchenDishes(@Param("kitchenId") kitchenId: string) {
    return this.prisma.dish.findMany({
      where: {
        kitchenId,
        active: true,
        portionsLeft: { gt: 0 },
        kitchen: { online: true, paused: false },
      },
      include: { customisations: { where: { active: true } } },
    });
  }
}
