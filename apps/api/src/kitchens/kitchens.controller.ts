import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import {
  AvailabilityDto,
  CreateDishDto,
  CustomisationDto,
  DishAvailabilityDto,
  KitchenLocationDto,
  KitchenDocumentDto,
  OperatingHoursDto,
  PauseDto,
  RemindersDto,
  UpsertKitchenDto,
  UpdateDishDto,
} from "./kitchens.dto";
import { KitchensService } from "./kitchens.service";

@Controller("kitchens")
@UseGuards(JwtAuthGuard)
export class KitchensController {
  constructor(private readonly kitchens: KitchensService) {}

  @Get("me")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  getProfile(@AuthUser() user: AuthenticatedUser) {
    return this.kitchens.getProfile(user.sub);
  }

  @Post("profile")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  upsertProfile(@AuthUser() user: AuthenticatedUser, @Body() dto: UpsertKitchenDto) {
    return this.kitchens.upsertProfile(user.sub, dto);
  }

  @Patch("location")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setLocation(@AuthUser() user: AuthenticatedUser, @Body() dto: KitchenLocationDto) {
    return this.kitchens.setLocation(user.sub, dto);
  }

  @Patch("availability")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setOnline(@AuthUser() user: AuthenticatedUser, @Body() dto: AvailabilityDto) {
    return this.kitchens.setOnline(user.sub, dto);
  }

  @Patch("pause")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setPaused(@AuthUser() user: AuthenticatedUser, @Body() dto: PauseDto) {
    return this.kitchens.setPaused(user.sub, dto);
  }

  @Patch("operating-hours")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setOperatingHours(@AuthUser() user: AuthenticatedUser, @Body() dto: OperatingHoursDto) {
    return this.kitchens.setOperatingHours(user.sub, dto);
  }

  @Patch("reminders")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setReminders(@AuthUser() user: AuthenticatedUser, @Body() dto: RemindersDto) {
    return this.kitchens.setReminders(user.sub, dto);
  }

  @Post("documents")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  addDocument(@AuthUser() user: AuthenticatedUser, @Body() dto: KitchenDocumentDto) {
    return this.kitchens.addDocument(user.sub, dto);
  }

  @Post("dishes")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  createDish(@AuthUser() user: AuthenticatedUser, @Body() dto: CreateDishDto) {
    return this.kitchens.createDish(user.sub, dto);
  }

  @Patch("dishes/:dishId")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  updateDish(
    @AuthUser() user: AuthenticatedUser,
    @Param("dishId") dishId: string,
    @Body() dto: UpdateDishDto,
  ) {
    return this.kitchens.updateDish(user.sub, dishId, dto);
  }

  @Patch("dishes/:dishId/availability")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  setDishAvailability(
    @AuthUser() user: AuthenticatedUser,
    @Param("dishId") dishId: string,
    @Body() dto: DishAvailabilityDto,
  ) {
    return this.kitchens.setDishAvailability(user.sub, dishId, dto.portionsLeft, dto.active);
  }

  @Delete("dishes/:dishId")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  deleteDish(@AuthUser() user: AuthenticatedUser, @Param("dishId") dishId: string) {
    return this.kitchens.deleteDish(user.sub, dishId);
  }

  @Post("dishes/:dishId/customisations")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  addCustomisation(
    @AuthUser() user: AuthenticatedUser,
    @Param("dishId") dishId: string,
    @Body() dto: CustomisationDto,
  ) {
    return this.kitchens.addCustomisation(user.sub, dishId, dto);
  }

  @Get("earnings/summary")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  earnings(@AuthUser() user: AuthenticatedUser) {
    return this.kitchens.earningsSummary(user.sub);
  }

  @Patch("admin/documents/:documentId/verify")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  verifyDocument(
    @AuthUser() user: AuthenticatedUser,
    @Param("documentId") documentId: string,
  ) {
    return this.kitchens.verifyDocument(user, documentId, true);
  }

  @Patch("admin/documents/:documentId/reject")
  @Roles(RoleType.ADMIN)
  @UseGuards(RolesGuard)
  rejectDocument(
    @AuthUser() user: AuthenticatedUser,
    @Param("documentId") documentId: string,
  ) {
    return this.kitchens.verifyDocument(user, documentId, false);
  }
}
