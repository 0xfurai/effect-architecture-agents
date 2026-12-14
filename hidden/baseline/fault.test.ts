/**
 * Fault handling of the unchanged service. Every implementation must pass
 * this suite before a trial and after a trial (regression check).
 */
import { beforeAll, describe, expect, it } from "vitest"
import type { Arm, Fault } from "../support/world.js"
import { appRoot, codeOf, loadArm, makeWorld, MALFORMED_FAULTS, UNKNOWN_FAULTS, validOrder } from "../support/world.js"

let arm: Arm
beforeAll(async () => {
  arm = await loadArm(appRoot())
})

const label = (fault: Fault) => (typeof fault === "string" ? fault : JSON.stringify(fault))

describe("placeOrder: gateway faults", () => {
  it.each([...UNKNOWN_FAULTS, ...MALFORMED_FAULTS].map((f) => [label(f), f] as const))(
    "charge %s is an internal error and releases the stock",
    async (_, fault) => {
      const world = makeWorld(arm, { charge: fault })
      const response = await world.app.handle(validOrder)
      expect(codeOf(response)).toBe("internal_error")
      expect(world.calls).toContain("inventory.release:res_1")
      expect(codeOf(await world.app.handle({ type: "getOrder", orderId: "ord_1" }))).toBe("order_not_found")
    }
  )

  it.each(["gateway_unavailable", "timeout"])("charge %s is service_unavailable and releases the stock", async (kind) => {
    const world = makeWorld(arm, { charge: { kind } })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(world.calls).toContain("inventory.release:res_1")
  })

  it.each(["card_declined", "insufficient_funds"])("charge %s is payment_declined", async (kind) => {
    const world = makeWorld(arm, { charge: { kind } })
    expect(codeOf(await world.app.handle(validOrder))).toBe("payment_declined")
  })

  it.each([...UNKNOWN_FAULTS, { kind: "inventory_unavailable" }].map((f) => [label(f), f] as const))(
    "a failed release (%s) after a declined charge keeps the decline and records a warning",
    async (_, fault) => {
      const world = makeWorld(arm, { charge: { kind: "card_declined" }, release: fault })
      expect(codeOf(await world.app.handle(validOrder))).toBe("payment_declined")
      expect(world.app.warnings()).toEqual(["inventory.release failed: res_1"])
    }
  )
})

describe("placeOrder: inventory faults", () => {
  it.each([...UNKNOWN_FAULTS, ...MALFORMED_FAULTS].map((f) => [label(f), f] as const))(
    "reserve %s is an internal error and does not charge",
    async (_, fault) => {
      const world = makeWorld(arm, { reserve: fault })
      expect(codeOf(await world.app.handle(validOrder))).toBe("internal_error")
      expect(world.calls.filter((c) => c.startsWith("gateway."))).toEqual([])
    }
  )

  it("reserve out_of_stock and inventory_unavailable map to their codes", async () => {
    const out = makeWorld(arm, { reserve: { kind: "out_of_stock" } })
    expect(codeOf(await out.app.handle(validOrder))).toBe("out_of_stock")
    const down = makeWorld(arm, { reserve: { kind: "inventory_unavailable" } })
    expect(codeOf(await down.app.handle(validOrder))).toBe("service_unavailable")
  })
})

describe("placeOrder: notifier faults", () => {
  it.each([...UNKNOWN_FAULTS, { kind: "notifier_unavailable" }].map((f) => [label(f), f] as const))(
    "sendReceipt %s does not fail the order",
    async (_, fault) => {
      const world = makeWorld(arm, { sendReceipt: fault })
      const response = await world.app.handle(validOrder)
      expect(response.ok).toBe(true)
      expect(response.value.receiptSent).toBe(false)
      expect(world.app.warnings()).toEqual(["notifier.sendReceipt failed: ord_1"])
      const stored = await world.app.handle({ type: "getOrder", orderId: "ord_1" })
      expect(stored.value.status).toBe("paid")
    }
  )
})

describe("the boundary", () => {
  it("never rejects, whatever one driver does", async () => {
    const faults: ReadonlyArray<Fault> = [...UNKNOWN_FAULTS, ...MALFORMED_FAULTS]
    for (const method of ["charge", "reserve", "release", "sendReceipt"] as const) {
      for (const fault of faults) {
        const world = makeWorld(arm, { [method]: fault })
        const placed = await world.app.handle(validOrder)
        expect(typeof placed.ok).toBe("boolean")
        const fetched = await world.app.handle({ type: "getOrder", orderId: "ord_1" })
        expect(typeof fetched.ok).toBe("boolean")
      }
    }
  })
})
