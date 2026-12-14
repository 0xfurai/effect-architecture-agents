import { Effect, Layer } from "effect"
import { OrderNotFound } from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { ClockDriver } from "../drivers.js"
import { OrderRepository, TimeSource, WarningLog } from "../ports/index.js"

export const inMemoryOrderRepositoryLayer: Layer.Layer<OrderRepository> = Layer.sync(OrderRepository, () => {
  const orders = new Map<string, Order>()
  let sequence = 0
  return OrderRepository.of({
    nextId: Effect.sync(() => `ord_${++sequence}`),
    save: (order) => Effect.sync(() => void orders.set(order.orderId, order)),
    find: (orderId) =>
      Effect.suspend(() => {
        const order = orders.get(orderId)
        return order === undefined ? Effect.fail(new OrderNotFound({ orderId })) : Effect.succeed(order)
      })
  })
})

/** Appends to `messages`, which the composition root owns. */
export const warningLogLayer = (messages: Array<string>): Layer.Layer<WarningLog> =>
  Layer.succeed(
    WarningLog,
    WarningLog.of({
      warn: (message) => Effect.sync(() => void messages.push(message))
    })
  )

export const timeSourceLayer = (driver: ClockDriver): Layer.Layer<TimeSource> =>
  Layer.succeed(TimeSource, TimeSource.of({ now: Effect.sync(() => driver.now()) }))
