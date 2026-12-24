import { BadRequestException, Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PrismaService } from "../prisma/prisma.service";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";

@Controller("catalog")
@UseGuards(JwtAuthGuard)
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("search")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  searchDishes(
    @AuthUser() user: AuthenticatedUser,
    @Query("q") query: string,
  ) {
    const term = query?.trim();
    if (!term || term.length < 2) {
      throw new BadRequestException("Enter at least two characters to search dishes");
    }
    return this.prisma.dish.findMany({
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
  }

  @Get("dishes")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  availableDishes(@AuthUser() user: AuthenticatedUser) {
    return this.prisma.dish.findMany({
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
  }

  @Get("kitchens/:kitchenId/dishes")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  kitchenDishes(@AuthUser() user: AuthenticatedUser, @Param("kitchenId") kitchenId: string) {
    return this.prisma.dish.findMany({
      where: {
        kitchenId,
        active: true,
        portionsLeft: { gt: 0 },
        kitchen: { online: true, paused: false, ownerId: { not: user.sub } },
      },
      include: { customisations: { where: { active: true } } },
    });
  }
}
