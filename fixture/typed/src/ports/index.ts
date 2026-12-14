import type {
  NotifierFailed,
  OutOfStock,
  PaymentDeclined,
  ServiceUnavailable,
  Unexpected
} from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { OrderItem } from "../drivers.js"
import type { Result } from "../result.js"

/** Port methods never reject. Every failure is in the `Result`. */
export interface PaymentGateway {
  charge(
    orderId: string,
    amountCents: number,
    cardToken: string
  ): Promise<Result<string, PaymentDeclined | ServiceUnavailable | Unexpected>>
}

export interface Inventory {
  reserve(
    orderId: string,
    items: ReadonlyArray<OrderItem>
  ): Promise<Result<string, OutOfStock | ServiceUnavailable | Unexpected>>
  release(reservationId: string): Promise<Result<void, ServiceUnavailable | Unexpected>>
}

export interface Notifier {
  sendReceipt(order: Order): Promise<Result<void, NotifierFailed>>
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
