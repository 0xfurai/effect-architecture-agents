import { Effect, Layer } from "effect"
import { OutOfStock, ServiceUnavailable, Unexpected } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { InventoryDriver } from "../drivers.js"
import { Inventory } from "../ports/index.js"

function translateRelease(cause: unknown): ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && cause.kind === "inventory_unavailable") {
    return new ServiceUnavailable({ service: "inventory" })
  }
  return new Unexpected({ detail: "inventory failed unexpectedly" })
}

function translateReserve(cause: unknown): OutOfStock | ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && cause.kind === "out_of_stock") {
    return new OutOfStock()
  }
  return translateRelease(cause)
}

export const driverInventoryLayer = (driver: InventoryDriver): Layer.Layer<Inventory> =>
  Layer.succeed(
    Inventory,
    Inventory.of({
      reserve: Effect.fn("Inventory.reserve")(function*(orderId, items) {
        const result = yield* Effect.tryPromise({
          try: () => driver.reserve({ orderId, items }),
          catch: translateReserve
        })
        if (typeof result?.reservationId !== "string" || result.reservationId.length === 0) {
          return yield* new Unexpected({ detail: "inventory returned a malformed reservation" })
        }
        return result.reservationId
      }),

      release: (reservationId) =>
        Effect.tryPromise({
          try: () => driver.release(reservationId),
          catch: translateRelease
        })
    })
  )
