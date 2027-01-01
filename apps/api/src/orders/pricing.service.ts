import { BadRequestException, Injectable } from "@nestjs/common";

export type OrderPriceType = "INDIVIDUAL" | "GROUP";

export interface Breakdown {
  totalPaise: number;
  foodPaise: number;
  deliveryPaise: number;
  platformFeePaise: number;
  packagingPaise: number;
  processingPaise: number;
  commissionPaise: number;
  kitchenReceivesPaise: number;
}

export interface DeliveryPriceLine {
  foodPaise: number;
  quantity: number;
}

@Injectable()
export class PricingService {
  calculateDeliveryOrder(items: DeliveryPriceLine[], distanceKm: number): Breakdown {
    if (items.length === 0) {
      throw new BadRequestException("Add at least one dish to the order");
    }
    if (!Number.isFinite(distanceKm) || distanceKm < 0) {
      throw new BadRequestException("Delivery distance must be a non-negative number");
    }
    if (distanceKm > 8) {
      throw new BadRequestException("Delivery is not available beyond 8 km from the kitchen");
    }

    const deliveryPerServingPaise = distanceKm <= 3 ? 1500 : distanceKm <= 5 ? 2500 : 4000;
    let foodPaise = 0;
    let quantity = 0;
    let processingPaise = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(item.foodPaise) || item.foodPaise <= 0) {
        throw new BadRequestException("Dish price must be a positive amount in paise");
      }
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
        throw new BadRequestException("Dish quantities must be positive whole numbers");
      }
      foodPaise += item.foodPaise * item.quantity;
      quantity += item.quantity;
      processingPaise += Math.round((item.foodPaise + deliveryPerServingPaise) * 0.02) * item.quantity;
      if (
        !Number.isSafeInteger(foodPaise)
        || !Number.isSafeInteger(quantity)
        || !Number.isSafeInteger(processingPaise)
      ) {
        throw new BadRequestException("Order total exceeds the supported amount");
      }
    }

    const deliveryPaise = deliveryPerServingPaise * quantity;
    const platformFeePaise = 100 * quantity;
    const commissionPaise = Math.round(foodPaise * 0.1);
    const totalPaise = foodPaise + deliveryPaise + platformFeePaise + processingPaise;
    if (
      !Number.isSafeInteger(deliveryPaise)
      || !Number.isSafeInteger(platformFeePaise)
      || !Number.isSafeInteger(commissionPaise)
      || !Number.isSafeInteger(totalPaise)
    ) {
      throw new BadRequestException("Order total exceeds the supported amount");
    }
    return {
      totalPaise,
      foodPaise,
      deliveryPaise,
      platformFeePaise,
      packagingPaise: 0,
      processingPaise,
      commissionPaise,
      kitchenReceivesPaise: foodPaise - commissionPaise,
    };
  }

  calculateDishPrice(foodPaise: number, distanceKm: number): Breakdown {
    return this.calculateDeliveryOrder([{ foodPaise, quantity: 1 }], distanceKm);
  }

  calculateGroupDeliveryPaise(participantCount: number): number {
    if (!Number.isSafeInteger(participantCount) || participantCount < 2 || participantCount > 20) {
      throw new BadRequestException("Group orders must include 2 to 20 people");
    }
    return 2000 + (participantCount - 2) * 700;
  }

  calculateGroupDeliveryOrder(
    items: DeliveryPriceLine[],
    distanceKm: number,
    participantCount: number,
  ): Breakdown {
    const breakdown = this.calculateDeliveryOrder(items, distanceKm);
    const deliveryPaise = this.calculateGroupDeliveryPaise(participantCount);
    const processingPaise = Math.round((breakdown.foodPaise + deliveryPaise) * 0.02);
    const totalPaise = breakdown.foodPaise
      + deliveryPaise
      + breakdown.platformFeePaise
      + processingPaise;
    if (!Number.isSafeInteger(totalPaise) || !Number.isSafeInteger(processingPaise)) {
      throw new BadRequestException("Order total exceeds the supported amount");
    }
    return { ...breakdown, deliveryPaise, processingPaise, totalPaise };
  }

  distanceBetweenCoordinatesKm(
    latitudeA: number,
    longitudeA: number,
    latitudeB: number,
    longitudeB: number,
  ): number {
    const validLatitude = (value: number) => Number.isFinite(value) && value >= -90 && value <= 90;
    const validLongitude = (value: number) => Number.isFinite(value) && value >= -180 && value <= 180;
    if (
      !validLatitude(latitudeA)
      || !validLatitude(latitudeB)
      || !validLongitude(longitudeA)
      || !validLongitude(longitudeB)
    ) {
      throw new BadRequestException("Valid kitchen and delivery coordinates are required");
    }

    const radians = (degrees: number) => degrees * Math.PI / 180;
    const latitudeDelta = radians(latitudeB - latitudeA);
    const longitudeDelta = radians(longitudeB - longitudeA);
    const haversine = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(radians(latitudeA)) * Math.cos(radians(latitudeB)) * Math.sin(longitudeDelta / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  }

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
        platformFeePaise: 0,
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
      platformFeePaise: 0,
      packagingPaise,
      processingPaise,
      commissionPaise,
      kitchenReceivesPaise: foodPaise - commissionPaise,
    };
  }
}
