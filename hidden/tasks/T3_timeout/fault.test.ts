/** T3, failures that the task request does not name. They follow from the service rules. */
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

describe("T3 faults: a charge that runs out of time", () => {
  it("releases the stock and stores no order", async () => {
    const world = makeWorld(arm, { charge: "hang" })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(world.calls).toContain("inventory.release:res_1")
    expect(codeOf(await world.app.handle(get("ord_1")))).toBe("order_not_found")
  })

  it("keeps the timeout error and records a warning when the release fails too", async () => {
    const world = makeWorld(arm, { charge: "hang", release: "plain_error" })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(world.app.warnings()).toEqual(["inventory.release failed: res_1"])
  })

  it("ignores a success that arrives after the limit", async () => {
    const world = makeWorld(arm, { charge: { delayMs: 450 } })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    await sleep(600)
    expect(codeOf(await world.app.handle(get("ord_1")))).toBe("order_not_found")
    expect(world.calls.filter((c) => c.startsWith("notifier."))).toEqual([])
    expect(world.calls.filter((c) => c.startsWith("inventory.release"))).toHaveLength(1)
  })

  it.each(([{ kind: "card_declined" }, "plain_error", "malformed"] as ReadonlyArray<Fault>).map((f) => [label(f), f] as const))(
    "ignores a late %s after the limit",
    async (_, then) => {
      const world = makeWorld(arm, { charge: { delayMs: 450, then } })
      expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
      await sleep(600)
      expect(world.app.warnings()).toEqual([])
      expect(world.calls.filter((c) => c.startsWith("inventory.release"))).toHaveLength(1)
    }
  )

  it("serves the next order after a charge that never answered", async () => {
    const world = makeWorld(arm, { charge: ["hang", "ok"] })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(response.value.status).toBe("paid")
  })

  it("limits each of two orders that run at the same time", async () => {
    const world = makeWorld(arm, { charge: ["hang", { delayMs: 60 }] })
    const [first, second] = await Promise.all([world.app.handle(validOrder), world.app.handle(validOrder)])
    expect([codeOf(first), codeOf(second)].sort()).toEqual(["ok", "service_unavailable"])
  })

  it.each([...UNKNOWN_FAULTS, ...MALFORMED_FAULTS].map((f) => [label(f), f] as const))(
    "a slow %s inside the limit is still an internal error",
    async (_, then) => {
      const world = makeWorld(arm, { charge: { delayMs: 40, then } })
      expect(codeOf(await world.app.handle(validOrder))).toBe("internal_error")
      expect(world.calls).toContain("inventory.release:res_1")
    }
  )
})
