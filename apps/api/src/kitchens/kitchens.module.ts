import { Module } from "@nestjs/common";
import { KitchensController } from "./kitchens.controller";
import { KitchensService } from "./kitchens.service";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  controllers: [KitchensController],
  providers: [KitchensService, RolesGuard],
})
export class KitchensModule {}
