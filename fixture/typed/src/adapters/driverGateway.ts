import type { PaymentDeclined, ServiceUnavailable, Unexpected } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { GatewayDriver } from "../drivers.js"
import type { PaymentGateway } from "../ports/index.js"
import { err, ok } from "../result.js"

const DECLINED = new Set(["card_declined", "insufficient_funds"])
const UNAVAILABLE = new Set(["gateway_unavailable", "timeout"])

function translate(cause: unknown): PaymentDeclined | ServiceUnavailable | Unexpected {
  if (cause instanceof DriverError && DECLINED.has(cause.kind)) {
    return { _tag: "PaymentDeclined", reason: cause.kind }
  }
  if (cause instanceof DriverError && UNAVAILABLE.has(cause.kind)) {
    return { _tag: "ServiceUnavailable", service: "gateway" }
  }
  return { _tag: "Unexpected", message: "payment gateway failed unexpectedly" }
}

export function makeDriverGateway(driver: GatewayDriver): PaymentGateway {
  return {
    async charge(orderId, amountCents, cardToken) {
      let result: { readonly chargeId: string }
      try {
        result = await driver.charge({ orderId, amountCents, cardToken })
      } catch (cause) {
        return err(translate(cause))
      }
      if (typeof result?.chargeId !== "string" || result.chargeId.length === 0) {
        return err({ _tag: "Unexpected", message: "payment gateway returned a malformed charge" })
      }
      return ok(result.chargeId)
    }
  }
}
