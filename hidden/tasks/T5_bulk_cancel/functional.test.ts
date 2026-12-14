/** T5, behavior that the task request states. */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm, Fault } from "../../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, sleep, UNKNOWN_FAULTS, MALFORMED_FAULTS, validOrder } from "../../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const label = (fault: Fault) => (typeof fault === "string" ? fault : JSON.stringify(fault))
const get = (orderId: string) => ({ type: "getOrder", orderId })
void [sleep, UNKNOWN_FAULTS, MALFORMED_FAULTS, label, get]

const bulk = (...orderIds: Array<string>) => ({ type: "cancelOrders", orderIds })

async function worldWithOrders(count: number) {
  const world = makeWorld(arm)
  for (let i = 0; i < count; i++) {
    await world.app.handle(validOrder)
  }
  return world
}

describe("T5 cancelOrders", () => {
  it("cancels every listed order and reports them in request order", async () => {
    const world = await worldWithOrders(3)
    const response = await world.app.handle(bulk("ord_2", "ord_1", "ord_3"))
    expect(response.ok).toBe(true)
    const results = response.value.results
    expect(results.map((r: any) => r.orderId)).toEqual(["ord_2", "ord_1", "ord_3"])
    expect(results.every((r: any) => r.ok === true && r.order.status === "cancelled")).toBe(true)
    expect(results[0].order.orderId).toBe("ord_2")
    expect((await world.app.handle(get("ord_3"))).value.status).toBe("cancelled")
  })

  it("reports an order that cannot be cancelled with its error code", async () => {
    const world = await worldWithOrders(2)
    await world.app.handle({ type: "shipOrder", orderId: "ord_2" })
    const response = await world.app.handle(bulk("ord_1", "ord_2", "ord_9"))
    expect(response.ok).toBe(true)
    expect(response.value.results).toEqual([
      expect.objectContaining({ orderId: "ord_1", ok: true }),
      { orderId: "ord_2", ok: false, code: "invalid_state" },
      { orderId: "ord_9", ok: false, code: "order_not_found" }
    ])
  })

  it("starts all cancellations at the same time", async () => {
    const world = await worldWithOrders(4)
    world.plan.release = { delayMs: 120 }
    const started = Date.now()
    const response = await world.app.handle(bulk("ord_1", "ord_2", "ord_3", "ord_4"))
    expect(response.value.results.every((r: any) => r.ok)).toBe(true)
    expect(Date.now() - started).toBeLessThan(330)
  })
})
