import { PricingService } from "../src/orders/pricing.service";

describe("PricingService", () => {
  const pricing = new PricingService();

  it("calculates the individual Rs 65 meal exactly", () => {
    expect(pricing.calculate("INDIVIDUAL")).toEqual({
      totalPaise: 6500,
      foodPaise: 4570,
      deliveryPaise: 1500,
      packagingPaise: 300,
      processingPaise: 130,
      commissionPaise: 457,
      kitchenReceivesPaise: 4113,
    });
  });

  it("calculates the group Rs 50 meal exactly", () => {
    expect(pricing.calculate("GROUP")).toEqual({
      totalPaise: 5000,
      foodPaise: 4100,
      deliveryPaise: 500,
      packagingPaise: 300,
      processingPaise: 100,
      commissionPaise: 410,
      kitchenReceivesPaise: 3690,
    });
  });

  it("rejects non-positive quantities", () => {
    expect(() => pricing.calculate("INDIVIDUAL", 0)).toThrow(
      "Quantity must be a positive integer",
    );
  });
});
