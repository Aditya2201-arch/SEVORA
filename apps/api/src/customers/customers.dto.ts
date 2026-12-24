import { IsOptional, IsString } from "class-validator";

export class CreateAddressDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsString()
  line1!: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsString()
  postalCode!: string;
}
