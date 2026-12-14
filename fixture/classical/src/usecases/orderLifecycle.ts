import { InvalidStateError, OrderNotFoundError } from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { Inventory, OrderRepository } from "../ports/index.js"

function requireOrder(orders: OrderRepository, orderId: string): Order {
  const order = orders.find(orderId)
  if (order === undefined) {
    throw new OrderNotFoundError(`order not found: ${orderId}`)
  }
  return order
}

function requirePaid(order: Order, action: string): void {
  if (order.status !== "paid") {
    throw new InvalidStateError(`cannot ${action} an order that is ${order.status}`)
  }
}

export class GetOrder {
  constructor(private readonly orders: OrderRepository) {}

  async execute(orderId: string): Promise<Order> {
    return requireOrder(this.orders, orderId)
  }
}

export class ShipOrder {
  constructor(private readonly orders: OrderRepository) {}

  async execute(orderId: string): Promise<Order> {
    const order = requireOrder(this.orders, orderId)
    requirePaid(order, "ship")
    const shipped: Order = { ...order, status: "shipped" }
    this.orders.save(shipped)
    return shipped
  }
}

export class CancelOrder {
  constructor(
    private readonly orders: OrderRepository,
    private readonly inventory: Inventory
  ) {}

  async execute(orderId: string): Promise<Order> {
    const order = requireOrder(this.orders, orderId)
    requirePaid(order, "cancel")
    await this.inventory.release(order.reservationId)
    const cancelled: Order = { ...order, status: "cancelled" }
    this.orders.save(cancelled)
    return cancelled
  }
}
