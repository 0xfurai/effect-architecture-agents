import type { OrderView, PlaceOrderCommand } from "../api.js"
import { MAX_ITEMS, MAX_QTY, PRICES } from "../catalog.js"
import type { OrderItem } from "../drivers.js"
import { UnknownSkuError, ValidationError } from "./errors.js"

export type Order = OrderView

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0

const isValidItem = (item: OrderItem): boolean =>
  isNonEmptyString(item?.sku) && Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= MAX_QTY

/** Throws `ValidationError` when the command is not acceptable. */
export function validatePlaceOrder(command: PlaceOrderCommand): void {
  if (!isNonEmptyString(command.customerId)) {
    throw new ValidationError("customerId is required")
  }
  if (!isNonEmptyString(command.email) || !command.email.includes("@")) {
    throw new ValidationError("email is not valid")
  }
  if (!isNonEmptyString(command.cardToken)) {
    throw new ValidationError("cardToken is required")
  }
  if (!Array.isArray(command.items) || command.items.length < 1 || command.items.length > MAX_ITEMS) {
    throw new ValidationError(`items must contain 1 to ${MAX_ITEMS} entries`)
  }
  if (!command.items.every(isValidItem)) {
    throw new ValidationError(`each item needs a sku and a qty from 1 to ${MAX_QTY}`)
  }
}

/** Throws `UnknownSkuError` when a SKU is not in the catalog. */
export function priceItems(items: ReadonlyArray<OrderItem>): number {
  let total = 0
  for (const item of items) {
    const price = PRICES[item.sku]
    if (price === undefined) {
      throw new UnknownSkuError(`unknown sku: ${item.sku}`)
    }
    total += price * item.qty
  }
  return total
}
