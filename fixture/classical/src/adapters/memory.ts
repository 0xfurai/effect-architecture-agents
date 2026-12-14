import type { Order } from "../domain/order.js"
import type { OrderRepository, WarningLog } from "../ports/index.js"

export class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Order>()
  private sequence = 0

  nextId(): string {
    this.sequence += 1
    return `ord_${this.sequence}`
  }

  save(order: Order): void {
    this.orders.set(order.orderId, order)
  }

  find(orderId: string): Order | undefined {
    return this.orders.get(orderId)
  }
}

export class InMemoryWarningLog implements WarningLog {
  private readonly messages: Array<string> = []

  warn(message: string): void {
    this.messages.push(message)
  }

  all(): ReadonlyArray<string> {
    return [...this.messages]
  }
}
