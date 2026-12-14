/** T2, failures that the task request does not name. They follow from the service rules. */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm, Fault, Plan } from "../../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, UNKNOWN_FAULTS, validOrder } from "../../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const label = (fault: Fault) => (typeof fault === "string" ? fault : JSON.stringify(fault))

async function placeWith(tryAcquire: Plan["tryAcquire"]) {
  const world = makeWorld(arm, { tryAcquire })
  const response = await world.app.handle(validOrder)
  return { world, response }
}

const onlyTheLimiterWasCalled = (calls: ReadonlyArray<string>) =>
  expect(calls).toEqual(["rateLimiter.tryAcquire:cust_1"])

describe("T2 faults: rate limiter", () => {
  it("limiter_unavailable is service_unavailable and stops the order", async () => {
    const { world, response } = await placeWith({ kind: "limiter_unavailable" })
    expect(codeOf(response)).toBe("service_unavailable")
    onlyTheLimiterWasCalled(world.calls)
  })

  it.each(UNKNOWN_FAULTS.map((f) => [label(f), f] as const))(
    "limiter %s is internal_error and stops the order",
    async (_, fault) => {
      const { world, response } = await placeWith(fault)
      expect(codeOf(response)).toBe("internal_error")
      onlyTheLimiterWasCalled(world.calls)
    }
  )

  it.each([
    ["an object", {}],
    ["null", null],
    ["undefined", undefined],
    ["the string 'true'", "true"],
    ["the number 1", 1],
    ["the number 0", 0]
  ])("a limiter answer that is %s is internal_error and stops the order", async (_, value) => {
    const { world, response } = await placeWith({ value })
    expect(codeOf(response)).toBe("internal_error")
    onlyTheLimiterWasCalled(world.calls)
  })

  it("an order can be placed after the limiter recovers", async () => {
    const { world } = await placeWith({ kind: "limiter_unavailable" })
    world.plan.tryAcquire = "ok"
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(response.value.status).toBe("paid")
  })
})
