import { NotifierError } from "../domain/errors.js"
import type { Order } from "../domain/order.js"
import type { NotifierDriver } from "../drivers.js"
import type { Notifier } from "../ports/index.js"

export class DriverNotifier implements Notifier {
  constructor(private readonly driver: NotifierDriver) {}

  async sendReceipt(order: Order): Promise<void> {
    try {
      await this.driver.sendReceipt({
        orderId: order.orderId,
        email: order.email,
        totalCents: order.totalCents
      })
    } catch {
      throw new NotifierError(`receipt not sent for ${order.orderId}`)
    }
  }
}
