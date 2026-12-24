import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { RoleType } from "@prisma/client";
import { AuthUser, AuthenticatedUser } from "../auth/auth.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../roles/roles.decorator";
import { RolesGuard } from "../roles/roles.guard";
import { CreateOrderDto, TestPaymentDto } from "./orders.dto";
import { OrdersService } from "./orders.service";

@Controller("orders")
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  placeOrder(@AuthUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    return this.orders.placeOrder(user.sub, dto);
  }

  @Get("mine")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  myOrders(@AuthUser() user: AuthenticatedUser) {
    return this.orders.customerOrders(user.sub);
  }

  @Get(":orderId/tracking")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  orderTracking(
    @AuthUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.orders.customerOrderTracking(user.sub, orderId);
  }

  @Post(":orderId/delivery-code")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  deliveryCode(
    @AuthUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.orders.customerDeliveryCode(user.sub, orderId);
  }

  @Post(":orderId/test-payment")
  @Roles(RoleType.CUSTOMER)
  @UseGuards(RolesGuard)
  testPayment(
    @AuthUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
    @Body() dto: TestPaymentDto,
  ) {
    return this.orders.testPayment(user.sub, orderId, dto);
  }

  @Get("kitchen")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  kitchenOrders(@AuthUser() user: AuthenticatedUser) {
    return this.orders.kitchenOrders(user.sub);
  }

  @Patch(":orderId/accept")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  accept(@AuthUser() user: AuthenticatedUser, @Param("orderId") orderId: string) {
    return this.orders.acceptOrder(user.sub, orderId);
  }

  @Patch(":orderId/reject")
  @Roles(RoleType.KITCHEN)
  @UseGuards(RolesGuard)
  reject(@AuthUser() user: AuthenticatedUser, @Param("orderId") orderId: string) {
    return this.orders.rejectOrder(user.sub, orderId);
  }
}
