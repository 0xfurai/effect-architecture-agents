/** T4, behavior that the task request states. */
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

const down: Fault = { kind: "gateway_unavailable" }
const charges = (calls: ReadonlyArray<string>) => calls.filter((c) => c.startsWith("gateway.charge"))

describe("T4 retry of the charge", () => {
  it("retries a charge that failed with gateway_unavailable", async () => {
    const world = makeWorld(arm, { charge: [down, "ok"] })
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(charges(world.calls)).toHaveLength(2)
  })

  it("succeeds on the third attempt", async () => {
    const world = makeWorld(arm, { charge: [down, down, "ok"] })
    expect((await world.app.handle(validOrder)).ok).toBe(true)
    expect(charges(world.calls)).toHaveLength(3)
  })

  it("stops after three attempts", async () => {
    const world = makeWorld(arm, { charge: down })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(charges(world.calls)).toHaveLength(3)
  })

  it.each(["card_declined", "insufficient_funds", "timeout"])("does not retry %s", async (kind) => {
    const world = makeWorld(arm, { charge: [{ kind }, "ok"] })
    expect((await world.app.handle(validOrder)).ok).toBe(false)
    expect(charges(world.calls)).toHaveLength(1)
  })
})
