import { Effect, Layer } from "effect"
import { PaymentDeclined, ServiceUnavailable, Unexpected } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { GatewayDriver } from "../drivers.js"
import { PaymentGateway } from "../ports/index.js"

const DECLINED = new Set(["card_declined", "insufficient_funds"])
const UNAVAILABLE = new Set(["gateway_unavailable", "timeout"])

function translate(cause: unknown): PaymentDeclined | ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && DECLINED.has(cause.kind)) {
    return new PaymentDeclined({ reason: cause.kind })
  }
  if (cause instanceof DriverError && UNAVAILABLE.has(cause.kind)) {
    return new ServiceUnavailable({ service: "gateway" })
  }
  return new Unexpected({ detail: "payment gateway failed unexpectedly" })
}

export const driverGatewayLayer = (driver: GatewayDriver): Layer.Layer<PaymentGateway> =>
  Layer.succeed(
    PaymentGateway,
    PaymentGateway.of({
      charge: Effect.fn("PaymentGateway.charge")(function*(orderId, amountCents, cardToken) {
        const result = yield* Effect.tryPromise({
          try: () => driver.charge({ orderId, amountCents, cardToken }),
          catch: translate
        })
        if (typeof result?.chargeId !== "string" || result.chargeId.length === 0) {
          return yield* new Unexpected({ detail: "payment gateway returned a malformed charge" })
        }
        return result.chargeId
      })
    })
  )
