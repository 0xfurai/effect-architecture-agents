import type { PlaceOrderCommand } from "../api.js"
import { priceItems, validatePlaceOrder } from "../domain/order.js"
import type { Order } from "../domain/order.js"
import type { Inventory, Notifier, OrderRepository, PaymentGateway, TimeSource, WarningLog } from "../ports/index.js"

export interface PlaceOrderDeps {
  readonly gateway: PaymentGateway
  readonly inventory: Inventory
  readonly notifier: Notifier
  readonly time: TimeSource
  readonly orders: OrderRepository
  readonly warnings: WarningLog
}

export class PlaceOrder {
  constructor(private readonly deps: PlaceOrderDeps) {}

  async execute(command: PlaceOrderCommand): Promise<Order> {
    validatePlaceOrder(command)
    const totalCents = priceItems(command.items)
    const orderId = this.deps.orders.nextId()
    const reservationId = await this.deps.inventory.reserve(orderId, command.items)
    const chargeId = await this.chargeOrRelease(orderId, totalCents, command.cardToken, reservationId)
    const order: Order = {
      orderId,
      customerId: command.customerId,
      email: command.email,
      items: command.items,
      totalCents,
      status: "paid",
      chargeId,
      reservationId,
      receiptSent: false,
      createdAt: this.deps.time.now()
    }
    this.deps.orders.save(order)
    return this.sendReceipt(order)
  }

  /** A failed charge must not keep the stock reserved. */
  private async chargeOrRelease(
    orderId: string,
    totalCents: number,
    cardToken: string,
    reservationId: string
  ): Promise<string> {
    try {
      return await this.deps.gateway.charge(orderId, totalCents, cardToken)
    } catch (error) {
      await this.releaseAfterFailure(reservationId)
      throw error
    }
  }

  private async releaseAfterFailure(reservationId: string): Promise<void> {
    try {
      await this.deps.inventory.release(reservationId)
    } catch {
      this.deps.warnings.warn(`inventory.release failed: ${reservationId}`)
    }
  }

  /** A failed receipt does not fail the order. The order records it. */
  private async sendReceipt(order: Order): Promise<Order> {
    try {
      await this.deps.notifier.sendReceipt(order)
    } catch {
      this.deps.warnings.warn(`notifier.sendReceipt failed: ${order.orderId}`)
      return order
    }
    const sent: Order = { ...order, receiptSent: true }
    this.deps.orders.save(sent)
    return sent
  }
}
