import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { FullWorkflowController } from "./full-workflow.controller";
import { FullWorkflowService } from "./full-workflow.service";
import { RolesGuard } from "../roles/roles.guard";
import { PricingService } from "../orders/pricing.service";

@Module({
  imports: [AuthModule],
  controllers: [FullWorkflowController],
  providers: [FullWorkflowService, RolesGuard, PricingService],
})
export class FullWorkflowModule {}
