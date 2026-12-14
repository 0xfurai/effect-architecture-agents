import type { NotifierDriver } from "../drivers.js"
import type { Notifier } from "../ports/index.js"
import { err, ok } from "../result.js"

export function makeDriverNotifier(driver: NotifierDriver): Notifier {
  return {
    async sendReceipt(order) {
      try {
        await driver.sendReceipt({
          orderId: order.orderId,
          email: order.email,
          totalCents: order.totalCents
        })
      } catch {
        return err({ _tag: "NotifierFailed", orderId: order.orderId })
      }
      return ok(undefined)
    }
  }
}
