import type { Order } from "../domain/order.js"
import type { OrderItem } from "../drivers.js"

/** Throws `PaymentDeclinedError`, `ServiceUnavailableError` or `UnexpectedError`. */
export interface PaymentGateway {
  charge(orderId: string, amountCents: number, cardToken: string): Promise<string>
}

/** Throws `OutOfStockError`, `ServiceUnavailableError` or `UnexpectedError`. */
export interface Inventory {
  reserve(orderId: string, items: ReadonlyArray<OrderItem>): Promise<string>
  release(reservationId: string): Promise<void>
}

/** Throws `NotifierError`. */
export interface Notifier {
  sendReceipt(order: Order): Promise<void>
}

export interface TimeSource {
  now(): number
}

export interface OrderRepository {
  nextId(): string
  save(order: Order): void
  find(orderId: string): Order | undefined
}

export interface WarningLog {
  warn(message: string): void
  all(): ReadonlyArray<string>
}
