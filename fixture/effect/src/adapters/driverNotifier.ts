import { Effect, Layer } from "effect"
import { NotifierFailed } from "../domain/errors.js"
import type { NotifierDriver } from "../drivers.js"
import { Notifier } from "../ports/index.js"

export const driverNotifierLayer = (driver: NotifierDriver): Layer.Layer<Notifier> =>
  Layer.succeed(
    Notifier,
    Notifier.of({
      sendReceipt: (order) =>
        Effect.tryPromise({
          try: () =>
            driver.sendReceipt({
              orderId: order.orderId,
              email: order.email,
              totalCents: order.totalCents
            }),
          catch: () => new NotifierFailed({ orderId: order.orderId })
        })
    })
  )
