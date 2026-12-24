import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CatalogController } from "./catalog.controller";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  imports: [AuthModule],
  controllers: [CatalogController],
  providers: [RolesGuard],
})
export class CatalogModule {}
