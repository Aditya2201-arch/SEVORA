import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CatalogController } from "./catalog.controller";
import { RolesGuard } from "../roles/roles.guard";
import { PricingService } from "../orders/pricing.service";

@Module({
  imports: [AuthModule],
  controllers: [CatalogController],
  providers: [RolesGuard, PricingService],
})
export class CatalogModule {}
