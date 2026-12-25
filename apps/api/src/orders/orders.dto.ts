import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export class OrderItemDto {
  @IsString()
  dishId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  customisations?: Record<string, unknown>;
}

export class CreateOrderDto {
  @IsString()
  kitchenId!: string;

  @IsString()
  addressId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class TestPaymentDto {
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @IsOptional()
  @IsString()
  providerPaymentId?: string;
}
