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
    expect(pricing.calculateDeliveryOrder([{ foodPaise: 5000, quantity: 1 }], 3)).toEqual({
      totalPaise: 6730,
      foodPaise: 5000,
      deliveryPaise: 1500,
      platformFeePaise: 100,
      packagingPaise: 0,
      processingPaise: 130,
      commissionPaise: 500,
      kitchenReceivesPaise: 4500,
    });
    expect(pricing.calculateDeliveryOrder([{ foodPaise: 5000, quantity: 1 }], 3.01).deliveryPaise).toBe(2500);
    expect(pricing.calculateDeliveryOrder([{ foodPaise: 5000, quantity: 1 }], 5.01).deliveryPaise).toBe(4000);
    expect(() => pricing.calculateDeliveryOrder([{ foodPaise: 5000, quantity: 1 }], 8.01)).toThrow(
      "Delivery is not available beyond 8 km from the kitchen",
    );
  });

  it("charges delivery and platform fees per serving and matches displayed dish prices", () => {
    const displayedPrices = [
      pricing.calculateDishPrice(5025, 3).totalPaise,
      pricing.calculateDishPrice(5025, 3).totalPaise,
    ];
    const checkout = pricing.calculateDeliveryOrder([{ foodPaise: 5025, quantity: 2 }], 3);

    expect(checkout).toMatchObject({
      totalPaise: 13512,
      foodPaise: 10050,
      deliveryPaise: 3000,
      platformFeePaise: 200,
      processingPaise: 262,
    });
    expect(checkout.totalPaise).toBe(displayedPrices.reduce((sum, price) => sum + price, 0));
  });

  it("charges group delivery at Rs 20 for two people plus Rs 7 per additional person", () => {
    expect(pricing.calculateGroupDeliveryPaise(2)).toBe(2000);
    expect(pricing.calculateGroupDeliveryPaise(3)).toBe(2700);
    expect(pricing.calculateGroupDeliveryPaise(4)).toBe(3400);
    expect(() => pricing.calculateGroupDeliveryPaise(1)).toThrow("Group orders must include 2 to 20 people");

    expect(pricing.calculateGroupDeliveryOrder([{ foodPaise: 5000, quantity: 2 }], 3, 2)).toMatchObject({
      totalPaise: 12440,
      foodPaise: 10000,
      deliveryPaise: 2000,
      platformFeePaise: 200,
      processingPaise: 240,
      commissionPaise: 1000,
      kitchenReceivesPaise: 9000,
    });
  });

  it("calculates straight-line distance from coordinates", () => {
    expect(pricing.distanceBetweenCoordinatesKm(0, 0, 0, 1)).toBeCloseTo(111.195, 2);
    expect(() => pricing.distanceBetweenCoordinatesKm(91, 0, 0, 0)).toThrow(
      "Valid kitchen and delivery coordinates are required",
    );
  });
});
