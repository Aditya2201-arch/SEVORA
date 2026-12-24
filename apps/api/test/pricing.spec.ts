import { PricingService } from "../src/orders/pricing.service";

describe("PricingService", () => {
  const pricing = new PricingService();

  it("calculates the individual Rs 65 meal exactly", () => {
    expect(pricing.calculate("INDIVIDUAL")).toEqual({
      totalPaise: 6500,
      foodPaise: 4570,
      deliveryPaise: 1500,
      platformFeePaise: 0,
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
      platformFeePaise: 0,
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

  it("calculates menu-price checkout fees at the distance-band boundary", () => {
    expect(pricing.calculateDeliveryOrder(5000, 3)).toEqual({
      totalPaise: 6730,
      foodPaise: 5000,
      deliveryPaise: 1500,
      platformFeePaise: 100,
      packagingPaise: 0,
      processingPaise: 130,
      commissionPaise: 500,
      kitchenReceivesPaise: 4500,
    });
    expect(pricing.calculateDeliveryOrder(5000, 3.01).deliveryPaise).toBe(2500);
    expect(pricing.calculateDeliveryOrder(5000, 5.01).deliveryPaise).toBe(4000);
    expect(() => pricing.calculateDeliveryOrder(5000, 8.01)).toThrow(
      "Delivery is not available beyond 8 km from the kitchen",
    );
  });

  it("calculates straight-line distance from coordinates", () => {
    expect(pricing.distanceBetweenCoordinatesKm(0, 0, 0, 1)).toBeCloseTo(111.195, 2);
    expect(() => pricing.distanceBetweenCoordinatesKm(91, 0, 0, 0)).toThrow(
      "Valid kitchen and delivery coordinates are required",
    );
  });
});
