import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  const allowedOrigins = [
    process.env.ADMIN_WEB_ORIGIN ?? "http://localhost:3000",
    process.env.BACKOFFICE_WEB_ORIGIN ?? "http://localhost:3002",
  ].flatMap((origins) => origins.split(",").map((origin) => origin.trim()).filter(Boolean));
  app.enableCors({
    origin: allowedOrigins,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(process.env.API_PORT ?? 3001);
}

bootstrap();
