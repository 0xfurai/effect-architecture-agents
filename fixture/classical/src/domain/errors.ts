import type { ErrorCode } from "../api.js"

/** Base class of every error that the service reports to a caller. */
export abstract class AppError extends Error {
  abstract readonly code: ErrorCode
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

export class ValidationError extends AppError {
  readonly code = "validation_failed"
}

export class UnknownSkuError extends AppError {
  readonly code = "unknown_sku"
}

export class OutOfStockError extends AppError {
  readonly code = "out_of_stock"
}

export class PaymentDeclinedError extends AppError {
  readonly code = "payment_declined"
}

export class ServiceUnavailableError extends AppError {
  readonly code = "service_unavailable"
}

export class OrderNotFoundError extends AppError {
  readonly code = "order_not_found"
}

export class InvalidStateError extends AppError {
  readonly code = "invalid_state"
}

/** A failure that the service does not know how to classify. */
export class UnexpectedError extends AppError {
  readonly code = "internal_error"
}

/** The receipt was not sent. This error does not fail an order. */
export class NotifierError extends AppError {
  readonly code = "internal_error"
}
