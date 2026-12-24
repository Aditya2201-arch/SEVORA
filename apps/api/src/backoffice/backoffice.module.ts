import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RolesGuard } from "../roles/roles.guard";
import { BackofficeController } from "./backoffice.controller";
import { BackofficeService } from "./backoffice.service";

@Module({
  imports: [AuthModule],
  controllers: [BackofficeController],
  providers: [BackofficeService, RolesGuard],
})
export class BackofficeModule {}
