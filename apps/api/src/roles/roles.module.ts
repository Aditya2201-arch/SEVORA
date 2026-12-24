import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthModule } from "../auth/auth.module";
import { RolesController } from "./roles.controller";
import { RolesGuard } from "./roles.guard";
import { RolesService } from "./roles.service";

@Module({
  imports: [
    AuthModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>("JWT_SECRET", "development-only-change-me"),
        signOptions: { expiresIn: "15m" },
      }),
    }),
  ],
  controllers: [RolesController],
  providers: [RolesService, RolesGuard],
})
export class RolesModule {}
