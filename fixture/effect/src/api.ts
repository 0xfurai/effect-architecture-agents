/**
 * The public boundary of the service. Callers use only these types and
 * `createApp` from `index.ts`.
 */
import type { OrderItem } from "./drivers.js"

export type OrderStatus = "paid" | "cancelled" | "shipped"

export interface OrderView {
  readonly orderId: string
  readonly customerId: string
  readonly email: string
  readonly items: ReadonlyArray<OrderItem>
  readonly totalCents: number
  readonly status: OrderStatus
  readonly chargeId: string
  readonly reservationId: string
  readonly receiptSent: boolean
  readonly createdAt: number
}

export interface PlaceOrderCommand {
  readonly type: "placeOrder"
  readonly customerId: string
  readonly email: string
  readonly items: ReadonlyArray<OrderItem>
  readonly cardToken: string
}

export interface GetOrderCommand {
  readonly type: "getOrder"
  readonly orderId: string
}

export interface CancelOrderCommand {
  readonly type: "cancelOrder"
  readonly orderId: string
}

export interface ShipOrderCommand {
  readonly type: "shipOrder"
  readonly orderId: string
}

export type Command =
  | PlaceOrderCommand
  | GetOrderCommand
  | CancelOrderCommand
  | ShipOrderCommand

export type ErrorCode =
  | "validation_failed"
  | "unknown_sku"
  | "out_of_stock"
  | "payment_declined"
  | "service_unavailable"
  | "order_not_found"
  | "invalid_state"
  | "internal_error"

export type Response =
  | { readonly ok: true; readonly value: OrderView }
  | { readonly ok: false; readonly error: { readonly code: ErrorCode; readonly message: string } }

export interface App {
  /** Never rejects. Every failure becomes a `Response` with `ok: false`. */
  handle(command: Command): Promise<Response>
  /** Operational warnings recorded since the app was created. */
  warnings(): ReadonlyArray<string>
}
