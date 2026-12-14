import type { PlaceOrderCommand } from "../api.js"
import type {
  OutOfStock,
  PaymentDeclined,
  ServiceUnavailable,
  Unexpected,
  UnknownSku,
  ValidationFailed
} from "../domain/errors.js"
import { priceItems, validatePlaceOrder } from "../domain/order.js"
import type { Order } from "../domain/order.js"
import type { Inventory, Notifier, OrderRepository, PaymentGateway, TimeSource, WarningLog } from "../ports/index.js"
import { ok } from "../result.js"
import type { Result } from "../result.js"

export interface PlaceOrderDeps {
  readonly gateway: PaymentGateway
  readonly inventory: Inventory
  readonly notifier: Notifier
  readonly time: TimeSource
  readonly orders: OrderRepository
  readonly warnings: WarningLog
}

export type PlaceOrderError =
  | ValidationFailed
  | UnknownSku
  | OutOfStock
  | PaymentDeclined
  | ServiceUnavailable
  | Unexpected

/** A failed charge must not keep the stock reserved. */
async function releaseAfterFailure(deps: PlaceOrderDeps, reservationId: string): Promise<void> {
  const released = await deps.inventory.release(reservationId)
  if (!released.ok) {
    deps.warnings.warn(`inventory.release failed: ${reservationId}`)
  }
}

/** A failed receipt does not fail the order. The order records it. */
async function sendReceipt(deps: PlaceOrderDeps, order: Order): Promise<Order> {
  const sent = await deps.notifier.sendReceipt(order)
  if (!sent.ok) {
    deps.warnings.warn(`notifier.sendReceipt failed: ${order.orderId}`)
    return order
  }
  const updated: Order = { ...order, receiptSent: true }
  deps.orders.save(updated)
  return updated
}

export async function placeOrder(
  deps: PlaceOrderDeps,
  command: PlaceOrderCommand
): Promise<Result<Order, PlaceOrderError>> {
  const valid = validatePlaceOrder(command)
  if (!valid.ok) {
    return valid
  }
  const total = priceItems(command.items)
  if (!total.ok) {
    return total
  }
  const orderId = deps.orders.nextId()
  const reservation = await deps.inventory.reserve(orderId, command.items)
  if (!reservation.ok) {
    return reservation
  }
  const charge = await deps.gateway.charge(orderId, total.value, command.cardToken)
  if (!charge.ok) {
    await releaseAfterFailure(deps, reservation.value)
    return charge
  }
  const order: Order = {
    orderId,
    customerId: command.customerId,
    email: command.email,
    items: command.items,
    totalCents: total.value,
    status: "paid",
    chargeId: charge.value,
    reservationId: reservation.value,
    receiptSent: false,
    createdAt: deps.time.now()
  }
  deps.orders.save(order)
  return ok(await sendReceipt(deps, order))
}
