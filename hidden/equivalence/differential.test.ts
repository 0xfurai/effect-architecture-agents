/**
 * Instrument validation: the three implementations must behave the same.
 * Random command sequences with random driver faults run against each one.
 * Responses (values and error codes), driver calls and warnings must match.
 * Error messages are free text and are not compared.
 */
import fc from "fast-check"
import path from "node:path"
import { beforeAll, expect, it } from "vitest"
import type { Arm, Fault, Plan } from "../support/world.js"
import { loadArm, makeWorld, okPlan } from "../support/world.js"

const FIXTURE = path.resolve(import.meta.dirname, "../../fixture")
const NAMES = ["classical", "typed", "effect"] as const

let arms: ReadonlyArray<Arm>
beforeAll(async () => {
  arms = await Promise.all(NAMES.map((name) => loadArm(path.join(FIXTURE, name))))
})

const fault = (kinds: ReadonlyArray<string>): fc.Arbitrary<Fault> =>
  fc.oneof(
    { weight: 6, arbitrary: fc.constant<Fault>("ok") },
    { weight: 3, arbitrary: fc.constantFrom(...kinds).map((kind): Fault => ({ kind })) },
    {
      weight: 2,
      arbitrary: fc.constantFrom<Fault>("plain_error", "sync_throw", "reject_string", "malformed", "null_result", {
        kind: "kind_nobody_knows"
      })
    }
  )

const plan: fc.Arbitrary<Partial<Plan>> = fc.record({
  charge: fault(["card_declined", "insufficient_funds", "gateway_unavailable", "timeout"]),
  reserve: fault(["out_of_stock", "inventory_unavailable"]),
  release: fault(["inventory_unavailable"]),
  sendReceipt: fault(["notifier_unavailable"])
})

const item = fc.record({
  sku: fc.constantFrom("SKU-APPLE", "SKU-BREAD", "SKU-MILK", "SKU-COFFEE", "SKU-LAPTOP", "SKU-NOPE", ""),
  qty: fc.oneof({ weight: 8, arbitrary: fc.integer({ min: 1, max: 100 }) }, fc.constantFrom(0, -1, 101, 1.5))
})

const placeOrder = fc.record({
  type: fc.constant("placeOrder"),
  customerId: fc.constantFrom("cust_1", "cust_2", ""),
  email: fc.constantFrom("ada@example.com", "lin@example.com", "not-an-email", ""),
  items: fc.oneof({ weight: 9, arbitrary: fc.array(item, { minLength: 0, maxLength: 4 }) }, fc.array(item, { minLength: 21, maxLength: 22 })),
  cardToken: fc.constantFrom("tok_visa", "tok_amex", "")
})

const orderId = fc.integer({ min: 1, max: 6 }).map((n) => `ord_${n}`)
const lifecycle = fc.record({ type: fc.constantFrom("getOrder", "shipOrder", "cancelOrder"), orderId })

const step = fc.record({
  command: fc.oneof({ weight: 2, arbitrary: placeOrder }, { weight: 3, arbitrary: lifecycle }),
  plan
})

type Step = { readonly command: unknown; readonly plan: Partial<Plan> }

const strip = (response: any) =>
  response.ok ? response : { ok: false, code: response.error.code, hasMessage: typeof response.error.message === "string" }

async function trace(arm: Arm, steps: ReadonlyArray<Step>) {
  const world = makeWorld(arm)
  const responses: Array<unknown> = []
  for (const { command, plan } of steps) {
    Object.assign(world.plan, okPlan(), plan)
    responses.push(strip(await world.app.handle(command)))
  }
  return { responses, calls: world.calls, warnings: world.app.warnings() }
}

it("classical, typed and effect behave the same on random sequences", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
      const [classical, typed, effect] = await Promise.all(arms.map((arm) => trace(arm, steps)))
      expect(typed).toEqual(classical)
      expect(effect).toEqual(classical)
    }),
    { numRuns: 2000, seed: 20261203 }
  )
})

it("the generator reaches every response code", async () => {
  const seen = new Set<string>()
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
      const { responses } = await trace(arms[0]!, steps)
      for (const r of responses as Array<any>) {
        seen.add(r.ok ? `ok:${r.value.status}` : r.code)
      }
    }),
    { numRuns: 2000, seed: 20261203 }
  )
  expect([...seen].sort()).toEqual([
    "internal_error",
    "invalid_state",
    "ok:cancelled",
    "ok:paid",
    "ok:shipped",
    "order_not_found",
    "out_of_stock",
    "payment_declined",
    "service_unavailable",
    "unknown_sku",
    "validation_failed"
  ])
})
