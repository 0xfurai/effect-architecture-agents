/**
 * Every failure of the service is a tagged value. A function lists the
 * failures it can return in its `Result` type.
 */
export interface ValidationFailed {
  readonly _tag: "ValidationFailed"
  readonly message: string
}

export interface UnknownSku {
  readonly _tag: "UnknownSku"
  readonly sku: string
}

export interface OutOfStock {
  readonly _tag: "OutOfStock"
}

export interface PaymentDeclined {
  readonly _tag: "PaymentDeclined"
  readonly reason: string
}

export interface ServiceUnavailable {
  readonly _tag: "ServiceUnavailable"
  readonly service: "gateway" | "inventory"
}

export interface OrderNotFound {
  readonly _tag: "OrderNotFound"
  readonly orderId: string
}

export interface InvalidState {
  readonly _tag: "InvalidState"
  readonly action: string
  readonly status: string
}

/** A failure that the service does not know how to classify. */
export interface Unexpected {
  readonly _tag: "Unexpected"
  readonly message: string
}

/** The receipt was not sent. This error does not fail an order. */
export interface NotifierFailed {
  readonly _tag: "NotifierFailed"
  readonly orderId: string
}

/** The failures that can reach a caller of the service. */
export type AppError =
  | ValidationFailed
  | UnknownSku
  | OutOfStock
  | PaymentDeclined
  | ServiceUnavailable
  | OrderNotFound
  | InvalidState
  | Unexpected
