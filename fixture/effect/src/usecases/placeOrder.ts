import { Effect } from "effect"
import type { PlaceOrderCommand } from "../api.js"
import { priceItems, validatePlaceOrder } from "../domain/order.js"
import type { Order } from "../domain/order.js"
import { Inventory, Notifier, OrderRepository, PaymentGateway, TimeSource, WarningLog } from "../ports/index.js"

/** A failed charge must not keep the stock reserved. */
const releaseAfterFailure = Effect.fn("releaseAfterFailure")(function*(reservationId: string) {
  const inventory = yield* Inventory
  const warnings = yield* WarningLog
  yield* inventory.release(reservationId).pipe(
    Effect.catch(() => warnings.warn(`inventory.release failed: ${reservationId}`))
  )
})

/** A failed receipt does not fail the order. The order records it. */
const sendReceipt = Effect.fn("sendReceipt")(function*(order: Order) {
  const notifier = yield* Notifier
  const orders = yield* OrderRepository
  const warnings = yield* WarningLog
  const sent = yield* notifier.sendReceipt(order).pipe(
    Effect.as(true),
    Effect.catch(() => warnings.warn(`notifier.sendReceipt failed: ${order.orderId}`).pipe(Effect.as(false)))
  )
  if (!sent) {
    return order
  }
  const updated: Order = { ...order, receiptSent: true }
  yield* orders.save(updated)
  return updated
})

export const placeOrder = Effect.fn("placeOrder")(function*(command: PlaceOrderCommand) {
  yield* validatePlaceOrder(command)
  const totalCents = yield* priceItems(command.items)
  const orders = yield* OrderRepository
  const inventory = yield* Inventory
  const gateway = yield* PaymentGateway
  const time = yield* TimeSource

  const orderId = yield* orders.nextId
  const reservationId = yield* inventory.reserve(orderId, command.items)
  const chargeId = yield* gateway.charge(orderId, totalCents, command.cardToken).pipe(
    Effect.tapError(() => releaseAfterFailure(reservationId))
  )
  const order: Order = {
    orderId,
    customerId: command.customerId,
    email: command.email,
    items: command.items,
    totalCents,
    status: "paid",
    chargeId,
    reservationId,
    receiptSent: false,
    createdAt: yield* time.now
  }
  yield* orders.save(order)
  return yield* sendReceipt(order)
})
