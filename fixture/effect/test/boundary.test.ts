import { describe, expect, it } from "vitest"
import type { PlaceOrderCommand } from "../src/api.js"
import { DriverError } from "../src/drivers.js"
import { createApp } from "../src/index.js"
import { makeFakeDrivers } from "./fakes.js"

const order: PlaceOrderCommand = {
  type: "placeOrder",
  customerId: "cust_1",
  email: "ada@example.com",
  items: [{ sku: "SKU-APPLE", qty: 2 }, { sku: "SKU-BREAD", qty: 1 }],
  cardToken: "tok_visa"
}

describe("placeOrder", () => {
  it("reserves, charges, saves and sends a receipt", async () => {
    const drivers = makeFakeDrivers()
    const app = createApp(drivers)
    const response = await app.handle(order)
    expect(response).toEqual({
      ok: true,
      value: {
        orderId: "ord_1",
        customerId: "cust_1",
        email: "ada@example.com",
        items: order.items,
        totalCents: 620,
        status: "paid",
        chargeId: "ch_1",
        reservationId: "res_1",
        receiptSent: true,
        createdAt: 1_700_000_001_000
      }
    })
    expect(drivers.calls).toEqual([
      "inventory.reserve:ord_1",
      "gateway.charge:ord_1",
      "notifier.sendReceipt:ord_1"
    ])
  })

  it("rejects an invalid command", async () => {
    const app = createApp(makeFakeDrivers())
    const response = await app.handle({ ...order, email: "not-an-email" })
    expect(response.ok).toBe(false)
    expect(!response.ok && response.error.code).toBe("validation_failed")
  })

  it("rejects an unknown SKU", async () => {
    const app = createApp(makeFakeDrivers())
    const response = await app.handle({ ...order, items: [{ sku: "SKU-NOPE", qty: 1 }] })
    expect(!response.ok && response.error.code).toBe("unknown_sku")
  })

  it("releases the reservation when the card is declined", async () => {
    const drivers = makeFakeDrivers({
      gateway: { charge: async () => { throw new DriverError("card_declined") } }
    })
    const app = createApp(drivers)
    const response = await app.handle(order)
    expect(!response.ok && response.error.code).toBe("payment_declined")
    expect(drivers.calls).toContain("inventory.release:res_1")
  })
})

describe("order lifecycle", () => {
  it("gets, ships and refuses to cancel a shipped order", async () => {
    const app = createApp(makeFakeDrivers())
    await app.handle(order)
    const shipped = await app.handle({ type: "shipOrder", orderId: "ord_1" })
    expect(shipped.ok && shipped.value.status).toBe("shipped")
    const fetched = await app.handle({ type: "getOrder", orderId: "ord_1" })
    expect(fetched.ok && fetched.value.status).toBe("shipped")
    const cancelled = await app.handle({ type: "cancelOrder", orderId: "ord_1" })
    expect(!cancelled.ok && cancelled.error.code).toBe("invalid_state")
  })

  it("cancels a paid order and releases its reservation", async () => {
    const drivers = makeFakeDrivers()
    const app = createApp(drivers)
    await app.handle(order)
    const cancelled = await app.handle({ type: "cancelOrder", orderId: "ord_1" })
    expect(cancelled.ok && cancelled.value.status).toBe("cancelled")
    expect(drivers.calls).toContain("inventory.release:res_1")
  })

  it("reports a missing order", async () => {
    const app = createApp(makeFakeDrivers())
    const response = await app.handle({ type: "getOrder", orderId: "ord_404" })
    expect(!response.ok && response.error.code).toBe("order_not_found")
  })
})
