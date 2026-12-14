import type { InvalidState, OrderNotFound, ServiceUnavailable, Unexpected } from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { Inventory, OrderRepository } from "../ports/index.js"
import { err, ok } from "../result.js"
import type { Result } from "../result.js"

function findOrder(orders: OrderRepository, orderId: string): Result<Order, OrderNotFound> {
  const order = orders.find(orderId)
  return order === undefined ? err({ _tag: "OrderNotFound", orderId }) : ok(order)
}

function findPaidOrder(
  orders: OrderRepository,
  orderId: string,
  action: string
): Result<Order, OrderNotFound | InvalidState> {
  const found = findOrder(orders, orderId)
  if (!found.ok) {
    return found
  }
  if (found.value.status !== "paid") {
    return err({ _tag: "InvalidState", action, status: found.value.status })
  }
  return found
}

export async function getOrder(orders: OrderRepository, orderId: string): Promise<Result<Order, OrderNotFound>> {
  return findOrder(orders, orderId)
}

export async function shipOrder(
  orders: OrderRepository,
  orderId: string
): Promise<Result<Order, OrderNotFound | InvalidState>> {
  const paid = findPaidOrder(orders, orderId, "ship")
  if (!paid.ok) {
    return paid
  }
  const shipped: Order = { ...paid.value, status: "shipped" }
  orders.save(shipped)
  return ok(shipped)
}

export async function cancelOrder(
  deps: { readonly orders: OrderRepository; readonly inventory: Inventory },
  orderId: string
): Promise<Result<Order, OrderNotFound | InvalidState | ServiceUnavailable | Unexpected>> {
  const paid = findPaidOrder(deps.orders, orderId, "cancel")
  if (!paid.ok) {
    return paid
  }
  const released = await deps.inventory.release(paid.value.reservationId)
  if (!released.ok) {
    return released
  }
  const cancelled: Order = { ...paid.value, status: "cancelled" }
  deps.orders.save(cancelled)
  return ok(cancelled)
}
