import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class AddRoleDto {
  @IsIn(["KITCHEN", "RIDER"])
  role!: "KITCHEN" | "RIDER";
}

export class SwitchRoleDto {
  @IsIn(["CUSTOMER", "KITCHEN", "RIDER", "ADMIN", "STAFF"])
  role!: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN" | "STAFF";
}

export class StaffRoleDto {
  @IsString()
  phone!: string;
}

export class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName!: string;
}

export class SelectInitialRolesDto {
  @IsIn(["CUSTOMER", "KITCHEN", "RIDER"], { each: true })
  roles!: Array<"CUSTOMER" | "KITCHEN" | "RIDER">;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName?: string;
}
