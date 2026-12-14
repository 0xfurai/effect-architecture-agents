/** T4, failures that the task request does not name. They follow from the service rules. */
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
const releases = (calls: ReadonlyArray<string>) => calls.filter((c) => c.startsWith("inventory.release"))

describe("T4 faults: retries", () => {
  it.each([...UNKNOWN_FAULTS, ...MALFORMED_FAULTS].map((f) => [label(f), f] as const))(
    "does not retry %s on the first attempt",
    async (_, fault) => {
      const world = makeWorld(arm, { charge: [fault, "ok"] })
      expect(codeOf(await world.app.handle(validOrder))).toBe("internal_error")
      expect(charges(world.calls)).toHaveLength(1)
      expect(releases(world.calls)).toHaveLength(1)
    }
  )

  it.each([
    ["card_declined", { kind: "card_declined" }, "payment_declined"],
    ["timeout", { kind: "timeout" }, "service_unavailable"],
    ["plain_error", "plain_error", "internal_error"],
    ["sync_throw", "sync_throw", "internal_error"],
    ["malformed", "malformed", "internal_error"]
  ] as ReadonlyArray<readonly [string, Fault, string]>)(
    "reports %s from the second attempt and stops",
    async (_, fault, code) => {
      const world = makeWorld(arm, { charge: [down, fault, "ok"] })
      expect(codeOf(await world.app.handle(validOrder))).toBe(code)
      expect(charges(world.calls)).toHaveLength(2)
      expect(releases(world.calls)).toHaveLength(1)
    }
  )

  it("releases the stock one time after the last attempt failed", async () => {
    const world = makeWorld(arm, { charge: down })
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(releases(world.calls)).toEqual(["inventory.release:res_1"])
    expect(codeOf(await world.app.handle(get("ord_1")))).toBe("order_not_found")
  })

  it("makes one order, one reservation and one receipt after a retry", async () => {
    const world = makeWorld(arm, { charge: [down, down, "ok"] })
    const response = await world.app.handle(validOrder)
    expect(response.value.orderId).toBe("ord_1")
    expect(world.calls.filter((c) => c.startsWith("inventory.reserve"))).toHaveLength(1)
    expect(world.calls.filter((c) => c.startsWith("notifier.sendReceipt"))).toHaveLength(1)
    expect(releases(world.calls)).toEqual([])
    expect(world.app.warnings()).toEqual([])
  })

  it("sends the same charge request on every attempt", async () => {
    const world = makeWorld(arm, { charge: [down, down, "ok"] })
    await world.app.handle(validOrder)
    const sent = world.requests.filter((r) => r.name === "gateway.charge").map((r) => r.request)
    expect(sent).toHaveLength(3)
    expect(sent[1]).toEqual(sent[0])
    expect(sent[2]).toEqual(sent[0])
  })

  it("counts the attempts for each order separately", async () => {
    const world = makeWorld(arm, { charge: [down, down, "ok", down, down, down, "ok"] })
    expect((await world.app.handle(validOrder)).ok).toBe(true)
    expect(codeOf(await world.app.handle(validOrder))).toBe("service_unavailable")
    expect(charges(world.calls)).toHaveLength(6)
  })
})
