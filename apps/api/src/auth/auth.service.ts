import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { RoleStatus, RoleType } from "@prisma/client";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { OtpProvider } from "./otp-provider";
import { RequestOtpDto, VerifyOtpDto } from "./dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject("OTP_PROVIDER") private readonly otpProvider: OtpProvider,
  ) {}

  normalizePhone(phone: string): string {
    const digits = phone.replace(/\D/g, "");
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
    return `+${digits}`;
  }

  private hashOtp(phone: string, otp: string): string {
    const secret = process.env.OTP_HASH_SECRET ?? "development-otp-secret";
    return createHash("sha256").update(`${phone}:${secret}:${otp}`).digest("hex");
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private timingSafeHashEquals(expected: string, actual: string): boolean {
    const expectedBuffer = Buffer.from(expected, "utf8");
    const actualBuffer = Buffer.from(actual, "utf8");
    return expectedBuffer.length === actualBuffer.length &&
      timingSafeEqual(expectedBuffer, actualBuffer);
  }

  async requestOtp(dto: RequestOtpDto): Promise<{ expiresInSeconds: number; testOtp?: string }> {
    const phone = this.normalizePhone(dto.phone);
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const recentCount = await this.prisma.otpChallenge.count({
      where: { phone, createdAt: { gte: tenMinutesAgo } },
    });
    if (recentCount >= 3) {
      throw new HttpException(
        "Too many OTP requests. Try again later.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const testMode = (process.env.NODE_ENV ?? "development") !== "production";
    const otp = testMode ? "123456" : String(randomInt(100000, 1000000));
    await this.prisma.otpChallenge.create({
      data: {
        phone,
        codeHash: this.hashOtp(phone, otp),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });
    await this.otpProvider.send(phone, otp);

    return {
      expiresInSeconds: 300,
      ...(testMode ? { testOtp: otp } : {}),
    };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{
    accessToken: string;
    refreshToken: string;
    user: { id: string; phone: string; roles: Array<{ role: RoleType; status: RoleStatus }> };
  }> {
    const phone = this.normalizePhone(dto.phone);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) throw new UnauthorizedException("OTP expired or not found");
    if (challenge.attemptCount >= 5) {
      throw new HttpException("Too many OTP attempts", HttpStatus.TOO_MANY_REQUESTS);
    }

    const actualHash = this.hashOtp(phone, dto.otp);
    if (!this.timingSafeHashEquals(challenge.codeHash, actualHash)) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attemptCount: { increment: 1 } },
      });
      throw new UnauthorizedException("Invalid OTP");
    }

    const configuredAdmins = (process.env.SEVORA_ADMIN_PHONES ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => this.normalizePhone(value));
    const isConfiguredAdmin = configuredAdmins.includes(phone);
    const user = await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      const verifiedUser = await tx.user.upsert({
        where: { phone },
        update: { phoneVerified: true },
        create: { phone, phoneVerified: true },
        include: { roles: true },
      });
      if (isConfiguredAdmin) {
        await tx.userRole.upsert({
          where: { userId_role: { userId: verifiedUser.id, role: RoleType.ADMIN } },
          update: { status: RoleStatus.ACTIVE, verifiedAt: new Date() },
          create: {
            userId: verifiedUser.id,
            role: RoleType.ADMIN,
            status: RoleStatus.ACTIVE,
            verifiedAt: new Date(),
          },
        });
        await tx.userRole.upsert({
          where: { userId_role: { userId: verifiedUser.id, role: RoleType.CUSTOMER } },
          update: { status: RoleStatus.ACTIVE, verifiedAt: new Date() },
          create: {
            userId: verifiedUser.id,
            role: RoleType.CUSTOMER,
            status: RoleStatus.ACTIVE,
            verifiedAt: new Date(),
          },
        });
      }
      return tx.user.findUniqueOrThrow({
        where: { id: verifiedUser.id },
        include: { roles: true },
      });
    });

    const activeRole = user.activeRole;
    const roleTypes = user.roles.map((role) => role.role);
    const refreshToken = randomBytes(48).toString("base64url");
    const refreshSession = await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        activeRole,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      select: { id: true },
    });
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      activeRole,
      roles: roleTypes,
      sid: refreshSession.id,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        phone: user.phone,
        roles: user.roles.map((role) => ({ role: role.role, status: role.status })),
      },
    };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenHash = this.hashToken(refreshToken);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: { include: { roles: true } } },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException("Invalid refresh session");
    }

    const nextRefreshToken = randomBytes(48).toString("base64url");
    const now = new Date();
    const activeRole = await this.prisma.$transaction(async (tx) => {
      const rotated = await tx.refreshSession.updateMany({
        where: {
          id: session.id,
          tokenHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          tokenHash: this.hashToken(nextRefreshToken),
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
      });
      if (rotated.count !== 1) {
        throw new UnauthorizedException("Invalid refresh session");
      }
      const updatedSession = await tx.refreshSession.findUniqueOrThrow({
        where: { id: session.id },
        select: { activeRole: true },
      });
      return updatedSession.activeRole;
    });
    const accessToken = await this.jwt.signAsync({
      sub: session.user.id,
      activeRole,
      roles: session.user.roles.map((role) => role.role),
      sid: session.id,
    });
    return { accessToken, refreshToken: nextRefreshToken };
  }
}
