import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { RolesController } from "./roles.controller";
import { RolesGuard } from "./roles.guard";
import { RolesService } from "./roles.service";

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? "development-only-change-me",
      signOptions: { expiresIn: "15m" },
    }),
  ],
  controllers: [RolesController],
  providers: [RolesService, RolesGuard],
})
export class RolesModule {}
