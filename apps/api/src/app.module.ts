import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { RolesModule } from "./roles/roles.module";
import { KitchensModule } from "./kitchens/kitchens.module";
import { OrdersModule } from "./orders/orders.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CustomersModule } from "./customers/customers.module";
import { FullWorkflowModule } from "./full-workflow/full-workflow.module";
import { BackofficeModule } from "./backoffice/backoffice.module";
import { ConfigModule } from "@nestjs/config";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] }),
    PrismaModule,
    AuthModule,
    RolesModule,
    KitchensModule,
    CustomersModule,
    CatalogModule,
    OrdersModule,
    FullWorkflowModule,
    BackofficeModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
