import { Module } from "@nestjs/common";
import { CustomersController } from "./customers.controller";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  controllers: [CustomersController],
  providers: [RolesGuard],
})
export class CustomersModule {}
