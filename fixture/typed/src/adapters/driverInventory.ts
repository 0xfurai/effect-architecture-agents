import type { OutOfStock, ServiceUnavailable, Unexpected } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { InventoryDriver } from "../drivers.js"
import type { Inventory } from "../ports/index.js"
import { err, ok } from "../result.js"

function translateRelease(cause: unknown): ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && cause.kind === "inventory_unavailable") {
    return { _tag: "ServiceUnavailable", service: "inventory" }
  }
  return { _tag: "Unexpected", message: "inventory failed unexpectedly" }
}

function translateReserve(cause: unknown): OutOfStock | ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && cause.kind === "out_of_stock") {
    return { _tag: "OutOfStock" }
  }
  return translateRelease(cause)
}

export function makeDriverInventory(driver: InventoryDriver): Inventory {
  return {
    async reserve(orderId, items) {
      let result: { readonly reservationId: string }
      try {
        result = await driver.reserve({ orderId, items })
      } catch (cause) {
        return err(translateReserve(cause))
      }
      if (typeof result?.reservationId !== "string" || result.reservationId.length === 0) {
        return err({ _tag: "Unexpected", message: "inventory returned a malformed reservation" })
      }
      return ok(result.reservationId)
    },

    async release(reservationId) {
      try {
        await driver.release(reservationId)
      } catch (cause) {
        return err(translateRelease(cause))
      }
      return ok(undefined)
    }
  }
}
