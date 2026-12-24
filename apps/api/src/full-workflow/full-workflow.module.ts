import { Module } from "@nestjs/common";
import { FullWorkflowController } from "./full-workflow.controller";
import { FullWorkflowService } from "./full-workflow.service";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  controllers: [FullWorkflowController],
  providers: [FullWorkflowService, RolesGuard],
})
export class FullWorkflowModule {}
