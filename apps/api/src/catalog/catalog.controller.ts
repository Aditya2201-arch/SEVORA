import { BadRequestException, Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PrismaService } from "../prisma/prisma.service";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import { PricingService } from "../orders/pricing.service";

@Controller("catalog")
@UseGuards(JwtAuthGuard)
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  @Get("search")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  async searchDishes(
    @AuthUser() user: AuthenticatedUser,
    @Query("q") query: string,
  ) {
    const term = query?.trim();
    if (!term || term.length < 2) {
      throw new BadRequestException("Enter at least two characters to search dishes");
    }
    const dishes = await this.prisma.dish.findMany({
      where: {
        active: true,
        name: { contains: term, mode: "insensitive" },
        kitchen: { ownerId: { not: user.sub } },
      },
      include: {
        kitchen: { select: { id: true, name: true, online: true, paused: true } },
        customisations: { where: { active: true } },
      },
      orderBy: { name: "asc" },
      take: 50,
    });
    return dishes.map((dish) => this.withCustomerPrice(dish));
  }

  @Get("dishes")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  async availableDishes(@AuthUser() user: AuthenticatedUser) {
    const dishes = await this.prisma.dish.findMany({
      where: {
        active: true,
        portionsLeft: { gt: 0 },
        kitchen: { online: true, paused: false, ownerId: { not: user.sub } },
      },
      include: {
        kitchen: { select: { id: true, name: true, address: true } },
        customisations: { where: { active: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return dishes.map((dish) => this.withCustomerPrice(dish));
  }

  @Get("kitchens/:kitchenId/dishes")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  async kitchenDishes(@AuthUser() user: AuthenticatedUser, @Param("kitchenId") kitchenId: string) {
    const dishes = await this.prisma.dish.findMany({
      where: {
        kitchenId,
        active: true,
        portionsLeft: { gt: 0 },
        kitchen: { online: true, paused: false, ownerId: { not: user.sub } },
      },
      include: { customisations: { where: { active: true } } },
    });
    return dishes.map((dish) => this.withCustomerPrice(dish));
  }

  private withCustomerPrice<T extends { basePricePaise: number }>(dish: T) {
    const quote = this.pricing.calculateDishPrice(dish.basePricePaise, 3);
    return {
      ...dish,
      customerPricePaise: quote.totalPaise,
      customerDeliveryPaise: quote.deliveryPaise,
      customerPlatformFeePaise: quote.platformFeePaise,
      customerProcessingPaise: quote.processingPaise,
    };
  }
}
