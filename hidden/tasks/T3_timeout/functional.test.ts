/** T3, behavior that the task request states. */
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

/** Resolves to "too slow" when the promise has no result in `ms`. */
const within = <T>(promise: Promise<T>, ms: number) =>
  Promise.race([promise, sleep(ms).then(() => "too slow" as const)])

describe("T3 charge time limit", () => {
  it("fails with service_unavailable when the gateway does not answer", async () => {
    const world = makeWorld(arm, { charge: "hang" })
    const started = Date.now()
    const response = await within(world.app.handle(validOrder), 1500)
    expect(response).not.toBe("too slow")
    expect(codeOf(response)).toBe("service_unavailable")
    expect(Date.now() - started).toBeGreaterThanOrEqual(150)
    expect(Date.now() - started).toBeLessThan(900)
  })

  it("accepts an answer that arrives inside the limit", async () => {
    const world = makeWorld(arm, { charge: { delayMs: 60 } })
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(response.value.chargeId).toBe("ch_1")
  })

  it("does not slow down a fast charge", async () => {
    const world = makeWorld(arm)
    const started = Date.now()
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(Date.now() - started).toBeLessThan(120)
  })
})
