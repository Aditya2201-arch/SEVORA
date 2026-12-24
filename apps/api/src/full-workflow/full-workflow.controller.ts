import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import {
  CustomOfferDto,
  CustomRequestDto,
  GroupItemsDto,
  JoinGroupOrderDto,
  GroupOrderDto,
  RiderLocationDto,
  RiderOnlineDto,
  RiderOtpDto,
  ScheduledOrderDto,
} from "./full-workflow.dto";
import { FullWorkflowService } from "./full-workflow.service";

@Controller()
@UseGuards(JwtAuthGuard)
export class FullWorkflowController {
  constructor(private readonly workflow: FullWorkflowService) {}

  @Get("rider/dashboard")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  riderDashboard(@AuthUser() user: AuthenticatedUser) {
    return this.workflow.riderDashboard(user.sub);
  }

  @Patch("rider/availability")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  riderOnline(@AuthUser() user: AuthenticatedUser, @Body() dto: RiderOnlineDto) {
    return this.workflow.setRiderOnline(user.sub, dto);
  }

  @Post("rider/location")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  riderLocation(@AuthUser() user: AuthenticatedUser, @Body() dto: RiderLocationDto) {
    return this.workflow.updateRiderLocation(user.sub, dto);
  }

  @Post("rider/orders/:orderId/accept")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  acceptDelivery(@AuthUser() user: AuthenticatedUser, @Param("orderId") orderId: string) {
    return this.workflow.acceptDelivery(user.sub, orderId);
  }

  @Post("rider/orders/:orderId/reject")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  rejectDelivery(@AuthUser() user: AuthenticatedUser, @Param("orderId") orderId: string) {
    return this.workflow.rejectDelivery(user.sub, orderId);
  }

  @Patch("rider/orders/:orderId/pickup")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  pickup(@AuthUser() user: AuthenticatedUser, @Param("orderId") orderId: string) {
    return this.workflow.markPickedUp(user.sub, orderId);
  }

  @Patch("rider/orders/:orderId/deliver")
  @Roles(RoleType.RIDER)
  @UseGuards(RolesGuard)
  deliver(
    @AuthUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
    @Body() dto: RiderOtpDto,
  ) {
    return this.workflow.markDelivered(user.sub, orderId, dto);
  }

  @Post("scheduled-orders")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  scheduled(@AuthUser() user: AuthenticatedUser, @Body() dto: ScheduledOrderDto) {
    return this.workflow.createScheduledOrder(user.sub, dto);
  }

  @Post("custom-meals")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  customRequest(@AuthUser() user: AuthenticatedUser, @Body() dto: CustomRequestDto) {
    return this.workflow.createCustomRequest(user.sub, dto);
  }

  @Post("kitchens/:kitchenId/custom-meals/:requestId/offers")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  customOffer(
    @AuthUser() user: AuthenticatedUser,
    @Param("kitchenId") kitchenId: string,
    @Param("requestId") requestId: string,
    @Body() dto: CustomOfferDto,
  ) {
    return this.workflow.proposeCustomOffer(user.sub, kitchenId, requestId, dto);
  }

  @Post("group-orders")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  groupOrder(@AuthUser() user: AuthenticatedUser, @Body() dto: GroupOrderDto) {
    return this.workflow.createGroupOrder(user.sub, dto);
  }

  @Get("group-orders/:invitation")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  getGroupOrder(
    @AuthUser() user: AuthenticatedUser,
    @Param("invitation") invitation: string,
  ) {
    return this.workflow.getGroupOrder(user.sub, invitation);
  }

  @Post("group-orders/:invitation/join")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  joinGroupOrder(
    @AuthUser() user: AuthenticatedUser,
    @Param("invitation") invitation: string,
    @Body() dto: JoinGroupOrderDto,
  ) {
    return this.workflow.joinGroupOrder(user.sub, invitation, dto.displayName);
  }

  @Put("group-orders/:invitation/items")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  saveGroupItems(
    @AuthUser() user: AuthenticatedUser,
    @Param("invitation") invitation: string,
    @Body() dto: GroupItemsDto,
  ) {
    return this.workflow.saveGroupOrderItems(user.sub, invitation, dto);
  }

  @Post("group-orders/:invitation/checkout")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  checkoutGroupOrder(
    @AuthUser() user: AuthenticatedUser,
    @Param("invitation") invitation: string,
  ) {
    return this.workflow.checkoutGroupOrder(user.sub, invitation);
  }
}
