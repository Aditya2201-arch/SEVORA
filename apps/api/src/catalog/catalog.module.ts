import { Module } from "@nestjs/common";
import { CatalogController } from "./catalog.controller";
import { RolesGuard } from "../roles/roles.guard";

@Module({
  controllers: [CatalogController],
  providers: [RolesGuard],
})
export class CatalogModule {}
