import { Injectable } from "@nestjs/common";

export type OrderPriceType = "INDIVIDUAL" | "GROUP";

export interface Breakdown {
  totalPaise: number;
  foodPaise: number;
  deliveryPaise: number;
  packagingPaise: number;
  processingPaise: number;
  commissionPaise: number;
  kitchenReceivesPaise: number;
}

@Injectable()
export class PricingService {
  calculate(type: OrderPriceType, quantity = 1): Breakdown {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error("Quantity must be a positive integer");
    }

    if (type === "INDIVIDUAL") {
      const foodPaise = 4570 * quantity;
      const deliveryPaise = 1500;
      const packagingPaise = 300 * quantity;
      const processingPaise = 130;
      const commissionPaise = 457 * quantity;
      const totalPaise = foodPaise + deliveryPaise + packagingPaise + processingPaise;
      return {
        totalPaise,
        foodPaise,
        deliveryPaise,
        packagingPaise,
        processingPaise,
        commissionPaise,
        kitchenReceivesPaise: foodPaise - commissionPaise,
      };
    }

    const foodPaise = 4100 * quantity;
    const deliveryPaise = 500;
    const packagingPaise = 300 * quantity;
    const processingPaise = 100;
    const commissionPaise = 410 * quantity;
    const totalPaise = foodPaise + deliveryPaise + packagingPaise + processingPaise;
    return {
      totalPaise,
      foodPaise,
      deliveryPaise,
      packagingPaise,
      processingPaise,
      commissionPaise,
      kitchenReceivesPaise: foodPaise - commissionPaise,
    };
  }
}
