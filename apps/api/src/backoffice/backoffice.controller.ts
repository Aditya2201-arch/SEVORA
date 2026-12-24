import { Controller, Get, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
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
  overview() {
    return this.backoffice.overview();
  }
}
