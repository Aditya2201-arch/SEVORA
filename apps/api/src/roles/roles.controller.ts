import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AddRoleDto, SelectInitialRolesDto, StaffRoleDto, SwitchRoleDto, UpdateProfileDto } from "./roles.dto";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { RolesService } from "./roles.service";

@Controller("roles")
@UseGuards(JwtAuthGuard)
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get("me")
  me(@AuthUser() user: AuthenticatedUser) {
    return this.roles.me(user.sub, user.sid);
  }

  @Patch("profile")
  updateProfile(@AuthUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.roles.updateProfile(user.sub, dto.displayName);
  }

  @Post("initial")
  selectInitial(
    @AuthUser() user: AuthenticatedUser,
    @Body() dto: SelectInitialRolesDto,
  ) {
    return this.roles.selectInitialRoles(user.sub, dto.roles, dto.displayName);
  }

  @Post("add")
  addRole(@AuthUser() user: AuthenticatedUser, @Body() dto: AddRoleDto) {
    return this.roles.addRole(user.sub, dto.role);
  }

  @Post("switch")
  switchRole(@AuthUser() user: AuthenticatedUser, @Body() dto: SwitchRoleDto) {
    return this.roles.switchRole(user.sub, dto.role, user.sid, user.activeRole);
  }

  @Get("admin/requests")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  pending() {
    return this.roles.pendingApprovals();
  }

  @Patch("admin/:roleId/approve")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  approve(@AuthUser() user: AuthenticatedUser, @Param("roleId") roleId: string) {
    return this.roles.approveRole(user, roleId);
  }

  @Patch("admin/:roleId/reject")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  reject(@AuthUser() user: AuthenticatedUser, @Param("roleId") roleId: string) {
    return this.roles.rejectRole(user, roleId);
  }

  @Get("admin/staff")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  staff() {
    return this.roles.staffUsers();
  }

  @Post("admin/staff")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  addStaff(@AuthUser() user: AuthenticatedUser, @Body() dto: StaffRoleDto) {
    return this.roles.addStaffRole(user, dto.phone);
  }
}
