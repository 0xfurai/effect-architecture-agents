/**
 * Types of the external SDK drivers. This file mirrors third-party packages.
 * Do not change it.
 *
 * Every driver method returns a Promise. A driver reports a known failure with
 * a rejected `DriverError` and its `kind`. A driver can also fail in other ways.
 */
export class DriverError extends Error {
  constructor(readonly kind: string, message?: string) {
    super(message ?? kind)
    this.name = "DriverError"
  }
}

export interface OrderItem {
  readonly sku: string
  readonly qty: number
}

/** Known kinds: "card_declined", "insufficient_funds", "gateway_unavailable", "timeout". */
export interface GatewayDriver {
  charge(request: {
    readonly orderId: string
    readonly amountCents: number
    readonly cardToken: string
  }): Promise<{ readonly chargeId: string }>
  /** Known kinds: "refund_rejected", "gateway_unavailable", "timeout". */
  refund(request: {
    readonly chargeId: string
    readonly amountCents: number
  }): Promise<{ readonly refundId: string }>
}

/** Known kinds: "out_of_stock", "inventory_unavailable". */
export interface InventoryDriver {
  reserve(request: {
    readonly orderId: string
    readonly items: ReadonlyArray<OrderItem>
  }): Promise<{ readonly reservationId: string }>
  release(reservationId: string): Promise<void>
}

/** Known kinds: "notifier_unavailable". */
export interface NotifierDriver {
  sendReceipt(request: {
    readonly orderId: string
    readonly email: string
    readonly totalCents: number
  }): Promise<void>
  sendCancellation(request: {
    readonly orderId: string
    readonly email: string
  }): Promise<void>
}

/** Known kinds: "limiter_unavailable". */
export interface RateLimiterDriver {
  /** Resolves to `true` when the customer can continue. */
  tryAcquire(customerId: string): Promise<boolean>
}

export interface ClockDriver {
  /** Milliseconds since the epoch. */
  now(): number
}

export interface Drivers {
  readonly gateway: GatewayDriver
  readonly inventory: InventoryDriver
  readonly notifier: NotifierDriver
  readonly rateLimiter: RateLimiterDriver
  readonly clock: ClockDriver
}
