import { PaymentDeclinedError, ServiceUnavailableError, UnexpectedError } from "../domain/errors.js"
import type { AppError } from "../domain/errors.js"
import { DriverError } from "../drivers.js"
import type { GatewayDriver } from "../drivers.js"
import type { PaymentGateway } from "../ports/index.js"

const DECLINED = new Set(["card_declined", "insufficient_funds"])
const UNAVAILABLE = new Set(["gateway_unavailable", "timeout"])

function translate(cause: unknown): AppError {
  if (cause instanceof DriverError && DECLINED.has(cause.kind)) {
    return new PaymentDeclinedError(`payment declined: ${cause.kind}`)
  }
  if (cause instanceof DriverError && UNAVAILABLE.has(cause.kind)) {
    return new ServiceUnavailableError(`payment gateway: ${cause.kind}`)
  }
  return new UnexpectedError("payment gateway failed unexpectedly")
}

export class DriverPaymentGateway implements PaymentGateway {
  constructor(private readonly driver: GatewayDriver) {}

  async charge(orderId: string, amountCents: number, cardToken: string): Promise<string> {
    let result: { readonly chargeId: string }
    try {
      result = await this.driver.charge({ orderId, amountCents, cardToken })
    } catch (cause) {
      throw translate(cause)
    }
    if (typeof result?.chargeId !== "string" || result.chargeId.length === 0) {
      throw new UnexpectedError("payment gateway returned a malformed charge")
    }
    return result.chargeId
  }
}
