import { OrderStatus } from "@prisma/client";
import { canTransition } from "../src/orders/order-state";

describe("order state machine", () => {
  it("allows the normal successful lifecycle", () => {
    expect(canTransition(OrderStatus.PLACED, OrderStatus.PAYMENT_CONFIRMED)).toBe(true);
    expect(canTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.KITCHEN_ACCEPTED)).toBe(true);
    expect(canTransition(OrderStatus.KITCHEN_ACCEPTED, OrderStatus.PREPARING)).toBe(true);
    expect(canTransition(OrderStatus.PREPARING, OrderStatus.RIDER_ASSIGNED)).toBe(true);
  });

  it("allows rejection and refund", () => {
    expect(canTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.KITCHEN_REJECTED)).toBe(true);
    expect(canTransition(OrderStatus.KITCHEN_REJECTED, OrderStatus.REFUNDED)).toBe(true);
  });

  it("blocks invalid transitions", () => {
    expect(canTransition(OrderStatus.PLACED, OrderStatus.DELIVERED)).toBe(false);
    expect(canTransition(OrderStatus.REFUNDED, OrderStatus.PAYMENT_CONFIRMED)).toBe(false);
  });
});
