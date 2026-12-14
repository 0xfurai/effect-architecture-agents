import { Effect } from "effect"
import { InvalidState } from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import { Inventory, OrderRepository } from "../ports/index.js"

const findPaidOrder = Effect.fn("findPaidOrder")(function*(orderId: string, action: string) {
  const orders = yield* OrderRepository
  const order = yield* orders.find(orderId)
  if (order.status !== "paid") {
    return yield* new InvalidState({ action, status: order.status })
  }
  return order
})

export const getOrder = Effect.fn("getOrder")(function*(orderId: string) {
  const orders = yield* OrderRepository
  return yield* orders.find(orderId)
})

export const shipOrder = Effect.fn("shipOrder")(function*(orderId: string) {
  const orders = yield* OrderRepository
  const order = yield* findPaidOrder(orderId, "ship")
  const shipped: Order = { ...order, status: "shipped" }
  yield* orders.save(shipped)
  return shipped
})

export const cancelOrder = Effect.fn("cancelOrder")(function*(orderId: string) {
  const orders = yield* OrderRepository
  const inventory = yield* Inventory
  const order = yield* findPaidOrder(orderId, "cancel")
  yield* inventory.release(order.reservationId)
  const cancelled: Order = { ...order, status: "cancelled" }
  yield* orders.save(cancelled)
  return cancelled
})
