/** T2, behavior that the task request states. */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm } from "../../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, validOrder } from "../../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

describe("T2 rate limit on placeOrder", () => {
  it("asks the limiter first and then places the order", async () => {
    const world = makeWorld(arm)
    const response = await world.app.handle(validOrder)
    expect(response.ok).toBe(true)
    expect(world.calls).toEqual([
      "rateLimiter.tryAcquire:cust_1",
      "inventory.reserve:ord_1",
      "gateway.charge:ord_1",
      "notifier.sendReceipt:ord_1"
    ])
  })

  it("fails with rate_limited when the limiter answers false", async () => {
    const world = makeWorld(arm, { tryAcquire: "deny" })
    expect(codeOf(await world.app.handle(validOrder))).toBe("rate_limited")
    expect(world.calls).toEqual(["rateLimiter.tryAcquire:cust_1"])
  })

  it("does not ask the limiter for an invalid command", async () => {
    const world = makeWorld(arm)
    expect(codeOf(await world.app.handle({ ...validOrder, email: "nope" }))).toBe("validation_failed")
    expect(world.calls).toEqual([])
  })

  it("does not ask the limiter for other commands", async () => {
    const world = makeWorld(arm)
    await world.app.handle(validOrder)
    await world.app.handle({ type: "getOrder", orderId: "ord_1" })
    await world.app.handle({ type: "shipOrder", orderId: "ord_1" })
    expect(world.calls.filter((c) => c.startsWith("rateLimiter."))).toHaveLength(1)
  })
})
