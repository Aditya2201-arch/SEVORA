import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { KitchensController } from "./kitchens.controller";
import { KitchensService } from "./kitchens.service";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  imports: [AuthModule],
  controllers: [KitchensController],
  providers: [KitchensService, RolesGuard],
})
export class KitchensModule {}
