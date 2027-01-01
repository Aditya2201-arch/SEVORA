import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { BadRequestException } from "@nestjs/common";
import { AuthenticatedUser } from "../src/auth/auth.decorator";
import { CustomersController } from "../src/customers/customers.controller";
import { CreateAddressDto } from "../src/customers/customers.dto";
import { PrismaService } from "../src/prisma/prisma.service";

describe("CreateAddressDto", () => {
  it("normalizes a numeric postal code to a string and accepts an address without coordinates", async () => {
    const dto = plainToInstance(CreateAddressDto, {
      line1: "House 12, Main Road",
      postalCode: 246174,
    });

    expect(dto.postalCode).toBe("246174");
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it("accepts a valid GPS coordinate pair", async () => {
    const dto = plainToInstance(CreateAddressDto, {
      line1: "Current location",
      latitude: 30.12345,
      longitude: 78.12345,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it("rejects GPS coordinates outside valid latitude and longitude ranges", async () => {
    const dto = plainToInstance(CreateAddressDto, {
      line1: "Current location",
      latitude: 91,
      longitude: 181,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});

describe("CustomersController.createAddress GPS coordinates", () => {
  it("stores both coordinates when provided", async () => {
    const create = jest.fn().mockResolvedValue({ id: "address-1" });
    const controller = new CustomersController({
      address: { create },
    } as unknown as PrismaService);

    await controller.createAddress(
      { sub: "customer-1" } as AuthenticatedUser,
      plainToInstance(CreateAddressDto, {
        line1: "Current location",
        latitude: 30.12345,
        longitude: 78.12345,
      }),
    );

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        line1: "Current location",
        latitude: 30.12345,
        longitude: 78.12345,
      }),
    });
  });

  it("rejects a partial GPS coordinate pair", async () => {
    const create = jest.fn();
    const controller = new CustomersController({
      address: { create },
    } as unknown as PrismaService);

    expect(() => controller.createAddress(
      { sub: "customer-1" } as AuthenticatedUser,
      plainToInstance(CreateAddressDto, { line1: "Current location", latitude: 30.12345 }),
    )).toThrow(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });
});
