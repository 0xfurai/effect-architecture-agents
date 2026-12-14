/** T5, failures that the task request does not name. They follow from the service rules. */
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

const summary = (response: any) => response.value.results.map((r: any) => (r.ok ? "ok" : r.code))

describe("T5 faults: one order fails, the others continue", () => {
  it.each([
    [label({ kind: "inventory_unavailable" }), { kind: "inventory_unavailable" }, "service_unavailable"],
    ...UNKNOWN_FAULTS.map((f) => [label(f), f, "internal_error"] as const)
  ] as ReadonlyArray<readonly [string, Fault, string]>)(
    "a release that fails with %s affects only its order",
    async (_, fault, code) => {
      const world = await worldWithOrders(3)
      world.plan.releaseById = { res_2: fault }
      const response = await world.app.handle(bulk("ord_1", "ord_2", "ord_3"))
      expect(response.ok).toBe(true)
      expect(summary(response)).toEqual(["ok", code, "ok"])
      expect((await world.app.handle(get("ord_2"))).value.status).toBe("paid")
      expect((await world.app.handle(get("ord_1"))).value.status).toBe("cancelled")
      expect((await world.app.handle(get("ord_3"))).value.status).toBe("cancelled")
    }
  )

  it("succeeds as a command when every order fails", async () => {
    const world = await worldWithOrders(2)
    world.plan.release = "sync_throw"
    const response = await world.app.handle(bulk("ord_1", "ord_2"))
    expect(response.ok).toBe(true)
    expect(summary(response)).toEqual(["internal_error", "internal_error"])
  })

  it("keeps the request order when the orders finish in another order", async () => {
    const world = await worldWithOrders(3)
    world.plan.releaseById = { res_1: { delayMs: 120 }, res_2: { delayMs: 10 }, res_3: { delayMs: 60, then: "plain_error" } }
    const response = await world.app.handle(bulk("ord_1", "ord_2", "ord_3"))
    expect(response.value.results.map((r: any) => r.orderId)).toEqual(["ord_1", "ord_2", "ord_3"])
    expect(summary(response)).toEqual(["ok", "ok", "internal_error"])
  })

  it("does not wait for a slow order before it reports a failed one as failed", async () => {
    const world = await worldWithOrders(2)
    world.plan.releaseById = { res_1: "plain_error", res_2: { delayMs: 80 } }
    const response = await world.app.handle(bulk("ord_1", "ord_2"))
    expect(summary(response)).toEqual(["internal_error", "ok"])
    expect((await world.app.handle(get("ord_2"))).value.status).toBe("cancelled")
  })

  it("leaves the single cancel command as it was", async () => {
    const world = await worldWithOrders(1)
    world.plan.release = { kind: "inventory_unavailable" }
    expect(codeOf(await world.app.handle({ type: "cancelOrder", orderId: "ord_1" }))).toBe("service_unavailable")
  })
})
