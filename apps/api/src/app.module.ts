import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { RolesModule } from "./roles/roles.module";
import { KitchensModule } from "./kitchens/kitchens.module";

@Module({
  imports: [PrismaModule, AuthModule, RolesModule, KitchensModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
