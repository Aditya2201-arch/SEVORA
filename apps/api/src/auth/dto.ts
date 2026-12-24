import { IsIn, IsOptional, IsString, Matches } from "class-validator";

export class RequestOtpDto {
  @IsString()
  @Matches(/^(?:\+91)?[6-9]\d{9}$/, {
    message: "Enter a valid Indian mobile number",
  })
  phone!: string;
}

export class VerifyOtpDto extends RequestOtpDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: "OTP must be six digits" })
  otp!: string;
}

export class RefreshDto {
  @IsString()
  refreshToken!: string;
}

export class SelectInitialRolesDto {
  @IsString({ each: true })
  @IsIn(["CUSTOMER", "KITCHEN", "RIDER"], { each: true })
  roles!: Array<"CUSTOMER" | "KITCHEN" | "RIDER">;

  @IsOptional()
  @IsString()
  displayName?: string;
}
