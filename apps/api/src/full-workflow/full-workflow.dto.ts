import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min } from "class-validator";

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
  @IsString({ each: true })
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
  @Max(20)
  participantCount!: number;

  @IsString()
  kitchenId!: string;

  @IsString()
  addressId!: string;
}

export interface GroupOrderItemInput {
  dishId: string;
  quantity: number;
  spice?: string;
  sweetness?: string;
}

export class GroupItemsDto {
  @IsArray()
  items!: GroupOrderItemInput[];
}

export class JoinGroupOrderDto {
  @IsOptional()
  @IsString()
  displayName?: string;
}
