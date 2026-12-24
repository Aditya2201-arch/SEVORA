import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { RoleStatus, RoleType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.decorator";
import {
  AvailabilityDto,
  CreateDishDto,
  CustomisationDto,
  KitchenDocumentDto,
  KitchenLocationDto,
  OperatingHoursDto,
  PauseDto,
  RemindersDto,
  UpsertKitchenDto,
  UpdateDishDto,
} from "./kitchens.dto";

@Injectable()
export class KitchensService {
  constructor(private readonly prisma: PrismaService) {}

  private async getOwnedKitchen(userId: string) {
    const role = await this.prisma.userRole.findUnique({
      where: { userId_role: { userId, role: RoleType.KITCHEN } },
    });
    if (!role || role.status !== RoleStatus.ACTIVE) {
      throw new ForbiddenException("The KITCHEN role is not active");
    }
    const kitchen = await this.prisma.kitchen.findFirst({
      where: { ownerId: userId },
      include: { documents: true, dishes: { include: { customisations: true } } },
    });
    if (!kitchen) throw new NotFoundException("Kitchen profile not created");
    return kitchen;
  }

  async getProfile(userId: string) {
    return this.getOwnedKitchen(userId);
  }

  async upsertProfile(userId: string, dto: UpsertKitchenDto) {
    const role = await this.prisma.userRole.findUnique({
      where: { userId_role: { userId, role: RoleType.KITCHEN } },
    });
    if (!role || role.status !== RoleStatus.ACTIVE) {
      throw new ForbiddenException("The KITCHEN role is not active");
    }

    const existing = await this.prisma.kitchen.findFirst({ where: { ownerId: userId } });
    const data = {
      name: dto.name,
      address: dto.address,
      fssaiNumber: dto.fssaiNumber,
      latitude: dto.latitude,
      longitude: dto.longitude,
      operatingHours: dto.operatingHours as object | undefined,
    };
    if (existing) {
      return this.prisma.kitchen.update({
        where: { id: existing.id },
        data,
        include: { documents: true, dishes: true },
      });
    }
    return this.prisma.kitchen.create({
      data: { ...data, ownerId: userId },
      include: { documents: true, dishes: true },
    });
  }

  async setLocation(userId: string, dto: KitchenLocationDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchen.update({
      where: { id: kitchen.id },
      data: { latitude: dto.latitude, longitude: dto.longitude },
    });
  }

  async setOnline(userId: string, dto: AvailabilityDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchen.update({
      where: { id: kitchen.id },
      data: { online: dto.online },
    });
  }

  async setPaused(userId: string, dto: PauseDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchen.update({
      where: { id: kitchen.id },
      data: { paused: dto.paused },
    });
  }

  async setOperatingHours(userId: string, dto: OperatingHoursDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchen.update({
      where: { id: kitchen.id },
      data: { operatingHours: dto.operatingHours as object },
    });
  }

  async setReminders(userId: string, dto: RemindersDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchen.update({
      where: { id: kitchen.id },
      data: {
        remindersEnabled: dto.enabled,
        reminderTimes: dto.times,
      },
    });
  }

  async addDocument(userId: string, dto: KitchenDocumentDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.kitchenDocument.create({
      data: { kitchenId: kitchen.id, type: dto.type, fileUrl: dto.fileUrl },
    });
  }

  async createDish(userId: string, dto: CreateDishDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    return this.prisma.dish.create({
      data: {
        kitchenId: kitchen.id,
        name: dto.name,
        dishType: dto.dishType ?? "SAVOURY",
        imageUrl: dto.imageUrl,
        basePricePaise: dto.basePricePaise,
        portionsLeft: dto.portionsLeft,
        preparationMode: dto.preparationMode,
        prepTimeMinutes: dto.prepTimeMinutes,
        spiceOptions: dto.spiceOptions,
        active: dto.active ?? true,
      },
      include: { customisations: true },
    });
  }

  async updateDish(userId: string, dishId: string, dto: UpdateDishDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    const dish = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId: kitchen.id },
    });
    if (!dish) throw new NotFoundException("Dish not found");
    return this.prisma.dish.update({
      where: { id: dishId },
      data: {
        name: dto.name,
        dishType: dto.dishType,
        imageUrl: dto.imageUrl,
        basePricePaise: dto.basePricePaise,
        portionsLeft: dto.portionsLeft,
        preparationMode: dto.preparationMode,
        prepTimeMinutes: dto.prepTimeMinutes,
        spiceOptions: dto.spiceOptions,
        active: dto.active,
      },
      include: { customisations: true },
    });
  }

  async setDishAvailability(userId: string, dishId: string, portionsLeft: number, active: boolean) {
    const kitchen = await this.getOwnedKitchen(userId);
    const dish = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId: kitchen.id },
    });
    if (!dish) throw new NotFoundException("Dish not found");
    return this.prisma.dish.update({
      where: { id: dishId },
      data: { portionsLeft, active },
    });
  }

  async deleteDish(userId: string, dishId: string) {
    const kitchen = await this.getOwnedKitchen(userId);
    const dish = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId: kitchen.id },
    });
    if (!dish) throw new NotFoundException("Dish not found");
    await this.prisma.dish.update({
      where: { id: dishId },
      data: { active: false, portionsLeft: 0 },
    });
  }

  async addCustomisation(userId: string, dishId: string, dto: CustomisationDto) {
    const kitchen = await this.getOwnedKitchen(userId);
    const dish = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId: kitchen.id },
    });
    if (!dish) throw new NotFoundException("Dish not found");
    return this.prisma.dishCustomisationOption.create({
      data: {
        dishId,
        name: dto.name,
        extraPricePaise: dto.extraPricePaise,
        free: dto.free,
        active: dto.active ?? true,
      },
    });
  }

  async earningsSummary(userId: string) {
    const kitchen = await this.getOwnedKitchen(userId);
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        beneficiaryId: kitchen.id,
        beneficiaryType: "KITCHEN",
        createdAt: { gte: startOfWeek },
        order: { status: "COMPLETED" },
      },
      select: { amountPaise: true, createdAt: true },
    });
    const today = entries
      .filter((entry) => entry.createdAt >= startOfDay)
      .reduce((sum, entry) => sum + entry.amountPaise, 0);
    const week = entries.reduce((sum, entry) => sum + entry.amountPaise, 0);
    return { todayPaise: today, weekPaise: week };
  }

  async verifyDocument(actor: AuthenticatedUser, documentId: string, verified: boolean) {
    const document = await this.prisma.kitchenDocument.findUnique({
      where: { id: documentId },
    });
    if (!document) throw new NotFoundException("Kitchen document not found");

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.kitchenDocument.update({
        where: { id: documentId },
        data: { verifiedAt: verified ? new Date() : null },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.sub,
          action: verified ? "VERIFY_KITCHEN_DOCUMENT" : "REJECT_KITCHEN_DOCUMENT",
          entityType: "KITCHEN_DOCUMENT",
          entityId: documentId,
          metadata: { kitchenId: document.kitchenId, type: document.type },
        },
      });
      return result;
    });
    return updated;
  }
}
