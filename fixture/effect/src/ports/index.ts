import { Context } from "effect"
import type { Effect } from "effect"
import type {
  NotifierFailed,
  OrderNotFound,
  OutOfStock,
  PaymentDeclined,
  ServiceUnavailable,
  Unexpected
} from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { OrderItem } from "../drivers.js"

export class PaymentGateway extends Context.Service<PaymentGateway, {
  charge(
    orderId: string,
    amountCents: number,
    cardToken: string
  ): Effect.Effect<string, PaymentDeclined | ServiceUnavailable | Unexpected>
}>()("payments/ports/PaymentGateway") {}

export class Inventory extends Context.Service<Inventory, {
  reserve(
    orderId: string,
    items: ReadonlyArray<OrderItem>
  ): Effect.Effect<string, OutOfStock | ServiceUnavailable | Unexpected>
  release(reservationId: string): Effect.Effect<void, ServiceUnavailable | Unexpected>
}>()("payments/ports/Inventory") {}

export class Notifier extends Context.Service<Notifier, {
  sendReceipt(order: Order): Effect.Effect<void, NotifierFailed>
}>()("payments/ports/Notifier") {}

export class TimeSource extends Context.Service<TimeSource, {
  readonly now: Effect.Effect<number>
}>()("payments/ports/TimeSource") {}

export class OrderRepository extends Context.Service<OrderRepository, {
  readonly nextId: Effect.Effect<string>
  save(order: Order): Effect.Effect<void>
  find(orderId: string): Effect.Effect<Order, OrderNotFound>
}>()("payments/ports/OrderRepository") {}

export class WarningLog extends Context.Service<WarningLog, {
  warn(message: string): Effect.Effect<void>
}>()("payments/ports/WarningLog") {}
