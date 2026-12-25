import { Controller, Get, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import { BackofficeService } from "./backoffice.service";

@Controller("backoffice")
@UseGuards(JwtAuthGuard, RolesGuard)
export class BackofficeController {
  constructor(private readonly backoffice: BackofficeService) {}

  @Get("overview")
  @Roles(RoleType.ADMIN, RoleType.STAFF)
  overview(@AuthUser() user: AuthenticatedUser) {
    return this.backoffice.overview(user.activeRole === RoleType.ADMIN);
  }
}
