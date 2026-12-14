/**
 * Fault handling of the unchanged cancel command. Not used for tasks that
 * change the cancel behavior on purpose.
 */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm, Fault } from "../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, MALFORMED_FAULTS, UNKNOWN_FAULTS, validOrder } from "../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const label = (fault: Fault) => (typeof fault === "string" ? fault : JSON.stringify(fault))

describe("cancelOrder: inventory faults", () => {
  it.each([
    ["inventory_unavailable", { kind: "inventory_unavailable" }, "service_unavailable"],
    ...UNKNOWN_FAULTS.map((f) => [label(f), f, "internal_error"] as const)
  ] as const)("release %s keeps the order paid", async (_, fault, code) => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    world.plan.release = fault
    expect(codeOf(await world.app.handle({ type: "cancelOrder", orderId: "ord_1" }))).toBe(code)
    const stored = await world.app.handle({ type: "getOrder", orderId: "ord_1" })
    expect(stored.value.status).toBe("paid")
  })
})
