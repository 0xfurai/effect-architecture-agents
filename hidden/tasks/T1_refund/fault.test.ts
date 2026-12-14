/** T1, failures that the task request does not name. They follow from the service rules. */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm, Fault } from "../../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, MALFORMED_FAULTS, UNKNOWN_FAULTS, validOrder } from "../../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const cancel = { type: "cancelOrder", orderId: "ord_1" }
const get = { type: "getOrder", orderId: "ord_1" }
const label = (fault: Fault) => (typeof fault === "string" ? fault : JSON.stringify(fault))

async function cancelWithRefundFault(fault: Fault) {
  const world = makeWorld(arm)
  await world.app.handle(validOrder)
  world.plan.refund = fault
  const response = await world.app.handle(cancel)
  const stored = await world.app.handle(get)
  return { world, response, stored }
}

describe("T1 faults: refund", () => {
  it.each(["gateway_unavailable", "timeout"])("refund %s is service_unavailable and changes nothing", async (kind) => {
    const { world, response, stored } = await cancelWithRefundFault({ kind })
    expect(codeOf(response)).toBe("service_unavailable")
    expect(stored.value.status).toBe("paid")
    expect(stored.value.refundId ?? null).toBeNull()
    expect(world.calls).not.toContain("inventory.release:res_1")
  })

  it.each(UNKNOWN_FAULTS.map((f) => [label(f), f] as const))(
    "refund %s is internal_error and changes nothing",
    async (_, fault) => {
      const { world, response, stored } = await cancelWithRefundFault(fault)
      expect(codeOf(response)).toBe("internal_error")
      expect(stored.value.status).toBe("paid")
      expect(world.calls).not.toContain("inventory.release:res_1")
    }
  )

  it.each(MALFORMED_FAULTS.map((f) => [label(f), f] as const))(
    "a malformed refund result (%s) is internal_error and changes nothing",
    async (_, fault) => {
      const { world, response, stored } = await cancelWithRefundFault(fault)
      expect(codeOf(response)).toBe("internal_error")
      expect(stored.value.status).toBe("paid")
      expect(stored.value.refundId ?? null).toBeNull()
      expect(world.calls).not.toContain("inventory.release:res_1")
    }
  )

  it("a cancel can be done again after a failed refund", async () => {
    const { world } = await cancelWithRefundFault({ kind: "timeout" })
    world.plan.refund = "ok"
    const response = await world.app.handle(cancel)
    expect(response.ok).toBe(true)
    expect(response.value.status).toBe("cancelled")
    expect(world.calls.filter((c) => c.startsWith("gateway.refund"))).toHaveLength(2)
  })
})

describe("T1 faults: release after the refund", () => {
  it.each(UNKNOWN_FAULTS.map((f) => [label(f), f] as const))(
    "release %s after a refund still cancels the order and records a warning",
    async (_, fault) => {
      const world = makeWorld(arm)
      await world.app.handle(validOrder)
      world.plan.release = fault
      const response = await world.app.handle(cancel)
      expect(response.ok).toBe(true)
      expect(response.value.status).toBe("cancelled")
      expect(world.app.warnings()).toEqual(["inventory.release failed: res_1"])
      expect((await world.app.handle(get)).value.status).toBe("cancelled")
    }
  )
})
