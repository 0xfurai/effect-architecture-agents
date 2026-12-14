import type { OrderView, PlaceOrderCommand } from "../api.js"
import { MAX_ITEMS, MAX_QTY, PRICES } from "../catalog.js"
import type { OrderItem } from "../drivers.js"
import { err, ok } from "../result.js"
import type { Result } from "../result.js"
import type { UnknownSku, ValidationFailed } from "./errors.js"

export type Order = OrderView

const invalid = (message: string): Result<never, ValidationFailed> =>
  err({ _tag: "ValidationFailed", message })

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0

const isValidItem = (item: OrderItem): boolean =>
  isNonEmptyString(item?.sku) && Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= MAX_QTY

export function validatePlaceOrder(command: PlaceOrderCommand): Result<PlaceOrderCommand, ValidationFailed> {
  if (!isNonEmptyString(command.customerId)) {
    return invalid("customerId is required")
  }
  if (!isNonEmptyString(command.email) || !command.email.includes("@")) {
    return invalid("email is not valid")
  }
  if (!isNonEmptyString(command.cardToken)) {
    return invalid("cardToken is required")
  }
  if (!Array.isArray(command.items) || command.items.length < 1 || command.items.length > MAX_ITEMS) {
    return invalid(`items must contain 1 to ${MAX_ITEMS} entries`)
  }
  if (!command.items.every(isValidItem)) {
    return invalid(`each item needs a sku and a qty from 1 to ${MAX_QTY}`)
  }
  return ok(command)
}

export function priceItems(items: ReadonlyArray<OrderItem>): Result<number, UnknownSku> {
  let total = 0
  for (const item of items) {
    const price = PRICES[item.sku]
    if (price === undefined) {
      return err({ _tag: "UnknownSku", sku: item.sku })
    }
    total += price * item.qty
  }
  return ok(total)
}
