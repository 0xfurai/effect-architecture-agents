import { OutOfStockError, ServiceUnavailableError, UnexpectedError } from "../domain/errors.js"
import type { AppError } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { InventoryDriver, OrderItem } from "../drivers.js"
import type { Inventory } from "../ports/index.js"

function translate(cause: unknown): AppError {
  if (cause instanceof DriverError && cause.kind === "out_of_stock") {
    return new OutOfStockError("an item is out of stock")
  }
  if (cause instanceof DriverError && cause.kind === "inventory_unavailable") {
    return new ServiceUnavailableError("inventory is unavailable")
  }
  return new UnexpectedError("inventory failed unexpectedly")
}

export class DriverInventory implements Inventory {
  constructor(private readonly driver: InventoryDriver) {}

  async reserve(orderId: string, items: ReadonlyArray<OrderItem>): Promise<string> {
    let result: { readonly reservationId: string }
    try {
      result = await this.driver.reserve({ orderId, items })
    } catch (cause) {
      throw translate(cause)
    }
    if (typeof result?.reservationId !== "string" || result.reservationId.length === 0) {
      throw new UnexpectedError("inventory returned a malformed reservation")
    }
    return result.reservationId
  }

  async release(reservationId: string): Promise<void> {
    try {
      await this.driver.release(reservationId)
    } catch (cause) {
      throw translate(cause)
    }
  }
}
