import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import type { CustomOrigin } from "@nestjs/common/interfaces/external/cors-options.interface";
import { AppModule } from "./app.module";

function isLocalWebOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" || !["3000", "3002"].includes(url.port)) return false;

  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost")) {
    return true;
  }
  const octets = host.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }
  return octets[0] === 10
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168)
    || (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  const allowedOrigins = [
    process.env.ADMIN_WEB_ORIGIN ?? "http://localhost:3000",
    process.env.BACKOFFICE_WEB_ORIGIN ?? "http://localhost:3002",
  ].flatMap((origins) => origins.split(",").map((origin) => origin.trim()).filter(Boolean));
  const corsOrigin: CustomOrigin = (origin, callback) => {
    callback(null, !origin || allowedOrigins.includes(origin) || isLocalWebOrigin(origin));
  };
  app.enableCors({
    origin: corsOrigin,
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
  await app.listen(process.env.API_PORT ?? 3001, "0.0.0.0");
}

bootstrap();
