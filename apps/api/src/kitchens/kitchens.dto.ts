import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Min } from "class-validator";

export class UpsertKitchenDto {
  @IsString()
  name!: string;

  @IsString()
  address!: string;

  @IsOptional()
  @IsString()
  fssaiNumber?: string;

  @IsOptional()
  latitude?: number;

  @IsOptional()
  longitude?: number;

  @IsOptional()
  operatingHours?: Record<string, unknown>;
}

export class AvailabilityDto {
  @IsBoolean()
  online!: boolean;
}

export class PauseDto {
  @IsBoolean()
  paused!: boolean;
}

export class OperatingHoursDto {
  operatingHours!: Record<string, unknown>;
}

export class RemindersDto {
  @IsBoolean()
  enabled!: boolean;

  @IsArray()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true })
  times!: string[];
}

export class KitchenDocumentDto {
  @IsString()
  type!: string;

  @IsString()
  fileUrl!: string;
}

export class CreateDishDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsIn(["SAVOURY", "SWEET"])
  dishType?: "SAVOURY" | "SWEET";

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsInt()
  @Min(1)
  basePricePaise!: number;

  @IsInt()
  @Min(0)
  portionsLeft!: number;

  @IsIn(["READY_NOW", "MADE_TO_ORDER"])
  preparationMode!: "READY_NOW" | "MADE_TO_ORDER";

  @IsInt()
  @Min(1)
  prepTimeMinutes!: number;

  @IsArray()
  @IsIn(["MILD", "MEDIUM", "HOT"], { each: true })
  spiceOptions!: string[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateDishDto extends CreateDishDto {}

export class CustomisationDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(0)
  extraPricePaise!: number;

  @IsBoolean()
  free!: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class DishAvailabilityDto {
  @IsInt()
  @Min(0)
  portionsLeft!: number;

  @IsBoolean()
  active!: boolean;
}
