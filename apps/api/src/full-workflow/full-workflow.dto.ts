import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Min } from "class-validator";

export class RiderOnlineDto {
  @IsBoolean()
  online!: boolean;
}

export class RiderOtpDto {
  @IsString()
  @Matches(/^\d{4,6}$/)
  otp!: string;
}

export class ScheduledOrderDto {
  @IsString()
  kitchenId!: string;

  @IsString()
  addressId!: string;

  @IsString()
  scheduledAt!: string;

  @IsArray()
  items!: Array<{ dishId: string; quantity: number }>;
}

export class CustomRequestDto {
  @IsString()
  description!: string;

  @IsOptional()
  @IsArray()
  kitchenIds?: string[];
}

export class CustomOfferDto {
  @IsInt()
  @Min(1)
  pricePaise!: number;

  @IsInt()
  @Min(1)
  prepTimeMinutes!: number;
}

export class GroupOrderDto {
  @IsInt()
  @Min(2)
  participantCount!: number;

  @IsString()
  kitchenId!: string;

  @IsString()
  addressId!: string;

  @IsArray()
  items!: Array<{ dishId: string; quantity: number; spice?: string; sweetness?: string }>;
}
