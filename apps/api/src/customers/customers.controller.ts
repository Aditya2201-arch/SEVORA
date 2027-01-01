import { BadRequestException, Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import { PrismaService } from "../prisma/prisma.service";
import { CreateAddressDto } from "./customers.dto";

@Controller("customers")
@UseGuards(JwtAuthGuard)
export class CustomersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("addresses")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  addresses(@AuthUser() user: AuthenticatedUser) {
    return this.prisma.address.findMany({
      where: { userId: user.sub },
      orderBy: { id: "asc" },
    });
  }

  @Post("addresses")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  createAddress(
    @AuthUser() user: AuthenticatedUser,
    @Body() dto: CreateAddressDto,
  ) {
    const line1 = dto.line1.trim();
    if (!line1) throw new BadRequestException("Enter your delivery address.");
    if ((dto.latitude === undefined) !== (dto.longitude === undefined)) {
      throw new BadRequestException("Provide both latitude and longitude for a GPS location.");
    }
    return this.prisma.address.create({
      data: {
        userId: user.sub,
        label: dto.label,
        line1,
        city: dto.city?.trim() || "",
        state: dto.state?.trim() || "",
        postalCode: dto.postalCode?.trim() || "",
        ...(dto.latitude === undefined || dto.longitude === undefined
          ? {}
          : { latitude: dto.latitude, longitude: dto.longitude }),
      },
    });
  }
}
