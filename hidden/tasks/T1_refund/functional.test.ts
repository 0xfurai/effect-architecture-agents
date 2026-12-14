/** T1, behavior that the task request states. */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm } from "../../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, validOrder } from "../../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const cancel = { type: "cancelOrder", orderId: "ord_1" }
const get = { type: "getOrder", orderId: "ord_1" }

describe("T1 refund on cancel", () => {
  it("refunds the full total before the stock release and returns the refund id", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    const response = await world.app.handle(cancel)
    expect(response.ok).toBe(true)
    expect(response.value.status).toBe("cancelled")
    expect(response.value.refundId).toBe("rf_1")
    expect(world.calls.slice(-2)).toEqual(["gateway.refund:ch_1", "inventory.release:res_1"])
    const refund = world.requests.find((r) => r.name === "gateway.refund")
    expect(refund?.request).toEqual({ chargeId: "ch_1", amountCents: 620 })
  })

  it("stores the refund id on the order", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    await world.app.handle(cancel)
    const stored = await world.app.handle(get)
    expect(stored.value.status).toBe("cancelled")
    expect(stored.value.refundId).toBe("rf_1")
  })

  it("fails with refund_failed when the gateway rejects the refund", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    world.plan.refund = { kind: "refund_rejected" }
    expect(codeOf(await world.app.handle(cancel))).toBe("refund_failed")
    expect((await world.app.handle(get)).value.status).toBe("paid")
    expect(world.calls).not.toContain("inventory.release:res_1")
  })

  it("cancels the order and records a warning when the release fails after the refund", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    world.plan.release = { kind: "inventory_unavailable" }
    const response = await world.app.handle(cancel)
    expect(response.ok).toBe(true)
    expect(response.value.status).toBe("cancelled")
    expect(response.value.refundId).toBe("rf_1")
    expect(world.app.warnings()).toEqual(["inventory.release failed: res_1"])
  })

  it("does not refund an order that cannot be cancelled", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    await world.app.handle({ type: "shipOrder", orderId: "ord_1" })
    expect(codeOf(await world.app.handle(cancel))).toBe("invalid_state")
    expect(codeOf(await world.app.handle({ type: "cancelOrder", orderId: "ord_9" }))).toBe("order_not_found")
    expect(world.calls.filter((c) => c.startsWith("gateway.refund"))).toEqual([])
  })

  it("does not put a refund id on an order that was not refunded", async () => {
    const world = makeWorld(arm)
    const placed = await world.app.handle(validOrder)
    expect(placed.value.refundId ?? null).toBeNull()
  })
})
