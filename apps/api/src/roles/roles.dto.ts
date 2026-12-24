import { IsIn, IsOptional, IsString } from "class-validator";

export class AddRoleDto {
  @IsIn(["KITCHEN", "RIDER"])
  role!: "KITCHEN" | "RIDER";
}

export class SwitchRoleDto {
  @IsIn(["CUSTOMER", "KITCHEN", "RIDER", "ADMIN"])
  role!: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN";
}

export class SelectInitialRolesDto {
  @IsIn(["CUSTOMER", "KITCHEN", "RIDER"], { each: true })
  roles!: Array<"CUSTOMER" | "KITCHEN" | "RIDER">;

  @IsOptional()
  @IsString()
  displayName?: string;
}
