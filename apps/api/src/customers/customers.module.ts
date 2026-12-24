import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomersController } from "./customers.controller";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  imports: [AuthModule],
  controllers: [CustomersController],
  providers: [RolesGuard],
})
export class CustomersModule {}
