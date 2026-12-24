import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { PricingService } from "./pricing.service";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  imports: [AuthModule],
  controllers: [OrdersController],
  providers: [OrdersService, PricingService, RolesGuard],
  exports: [PricingService],
})
export class OrdersModule {}
