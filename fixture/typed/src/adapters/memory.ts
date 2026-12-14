import type { Order } from "../domain/order.js"
import type { OrderRepository, WarningLog } from "../ports/index.js"

export function makeInMemoryOrderRepository(): OrderRepository {
  const orders = new Map<string, Order>()
  let sequence = 0
  return {
    nextId: () => `ord_${++sequence}`,
    save: (order) => void orders.set(order.orderId, order),
    find: (orderId) => orders.get(orderId)
  }
}

export function makeInMemoryWarningLog(): WarningLog {
  const messages: Array<string> = []
  return {
    warn: (message) => void messages.push(message),
    all: () => [...messages]
  }
}
