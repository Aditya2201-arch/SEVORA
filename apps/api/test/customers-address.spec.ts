import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateAddressDto } from "../src/customers/customers.dto";

describe("CreateAddressDto", () => {
  it("normalizes a numeric postal code to a string and accepts an address without coordinates", async () => {
    const dto = plainToInstance(CreateAddressDto, {
      line1: "House 12, Main Road",
      postalCode: 246174,
    });

    expect(dto.postalCode).toBe("246174");
    await expect(validate(dto)).resolves.toHaveLength(0);
  });
});
