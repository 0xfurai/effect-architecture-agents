import { Schema } from "effect"

/**
 * Every failure of the service is a tagged error. An effect lists the failures
 * it can produce in its error channel.
 */
export class ValidationFailed extends Schema.TaggedError<ValidationFailed>()("ValidationFailed", {
  detail: Schema.String
}) {}

export class UnknownSku extends Schema.TaggedError<UnknownSku>()("UnknownSku", {
  sku: Schema.String
}) {}

export class OutOfStock extends Schema.TaggedError<OutOfStock>()("OutOfStock", {}) {}

export class PaymentDeclined extends Schema.TaggedError<PaymentDeclined>()("PaymentDeclined", {
  reason: Schema.String
}) {}

export class ServiceUnavailable extends Schema.TaggedError<ServiceUnavailable>()("ServiceUnavailable", {
  service: Schema.Literals(["gateway", "inventory"])
}) {}

export class OrderNotFound extends Schema.TaggedError<OrderNotFound>()("OrderNotFound", {
  orderId: Schema.String
}) {}

export class InvalidState extends Schema.TaggedError<InvalidState>()("InvalidState", {
  action: Schema.String,
  status: Schema.String
}) {}

/** A failure that the service does not know how to classify. */
export class Unexpected extends Schema.TaggedError<Unexpected>()("Unexpected", {
  detail: Schema.String
}) {}

/** The receipt was not sent. This error does not fail an order. */
export class NotifierFailed extends Schema.TaggedError<NotifierFailed>()("NotifierFailed", {
  orderId: Schema.String
}) {}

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
