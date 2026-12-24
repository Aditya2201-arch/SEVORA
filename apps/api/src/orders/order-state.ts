import { OrderStatus } from "@prisma/client";

export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  PLACED: [OrderStatus.PAYMENT_CONFIRMED, OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  PAYMENT_CONFIRMED: [OrderStatus.KITCHEN_ACCEPTED, OrderStatus.KITCHEN_REJECTED, OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  KITCHEN_ACCEPTED: [OrderStatus.PREPARING, OrderStatus.DELAYED_PREPARATION, OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  PREPARING: [OrderStatus.RIDER_ASSIGNED, OrderStatus.DELAYED_PREPARATION, OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  RIDER_ASSIGNED: [OrderStatus.RIDER_AT_KITCHEN, OrderStatus.FAILED_DELIVERY, OrderStatus.CANCELLED],
  RIDER_AT_KITCHEN: [OrderStatus.PICKED_UP, OrderStatus.FAILED_DELIVERY, OrderStatus.CANCELLED],
  PICKED_UP: [OrderStatus.DELIVERED, OrderStatus.FAILED_DELIVERY],
  DELIVERED: [OrderStatus.COMPLETED, OrderStatus.FAILED_DELIVERY],
  COMPLETED: [OrderStatus.EARNINGS_RECORDED],
  EARNINGS_RECORDED: [],
  KITCHEN_REJECTED: [OrderStatus.REFUNDED],
  NO_RIDER_AVAILABLE: [OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  DELAYED_PREPARATION: [OrderStatus.PREPARING, OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  FAILED_DELIVERY: [OrderStatus.CANCELLED, OrderStatus.REFUNDED, OrderStatus.RIDER_ASSIGNED],
  CANCELLED: [OrderStatus.REFUNDED],
  REFUNDED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}
