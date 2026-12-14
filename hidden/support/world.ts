/**
 * Test world for the hidden suites: loads one implementation of the service
 * from a workspace folder and gives it drivers with programmable faults.
 */
import { pathToFileURL } from "node:url"
import path from "node:path"

export type Fault =
  | "ok"
  | "plain_error"
  | "sync_throw"
  | "reject_string"
  | "malformed"
  | "null_result"
  /** The promise never settles. */
  | "hang"
  | { readonly kind: string }
  /** Settles after `delayMs` with `then` (default "ok"). */
  | { readonly delayMs: number; readonly then?: Fault }

/** One fault for every call, or a list with one fault for each call (the last one repeats). */
export type Entry = Fault | ReadonlyArray<Fault>

export interface Plan {
  charge: Entry
  refund: Entry
  reserve: Entry
  release: Entry
  sendReceipt: Entry
  sendCancellation: Entry
  tryAcquire: Fault | "deny" | { readonly value: unknown }
  /** Overrides `release` for the listed reservation ids. */
  releaseById: Record<string, Fault>
}

export const okPlan = (): Plan => ({
  charge: "ok",
  refund: "ok",
  reserve: "ok",
  release: "ok",
  sendReceipt: "ok",
  sendCancellation: "ok",
  tryAcquire: "ok",
  releaseById: {}
})

type DriverErrorClass = new(kind: string, message?: string) => Error

export interface Arm {
  readonly createApp: (drivers: unknown) => AppLike
  readonly DriverError: DriverErrorClass
}

export interface AppLike {
  handle(command: unknown): Promise<any>
  warnings(): ReadonlyArray<string>
}

export async function loadArm(root: string): Promise<Arm> {
  const load = (file: string) => import(pathToFileURL(path.join(root, "src", file)).href)
  const [index, drivers] = await Promise.all([load("index.ts"), load("drivers.ts")])
  return { createApp: index.createApp, DriverError: drivers.DriverError }
}

/** The workspace under test, from the APP_ROOT environment variable. */
export function appRoot(): string {
  const root = process.env.APP_ROOT
  if (!root) {
    throw new Error("APP_ROOT is not set")
  }
  return path.resolve(root)
}

export interface World {
  readonly app: AppLike
  readonly plan: Plan
  readonly calls: Array<string>
  /** The request object of every driver call, in order. */
  readonly requests: Array<{ readonly name: string; readonly request: unknown }>
}

const SIMPLE: Record<string, <T>(value: () => T) => Promise<T>> = {
  ok: (value) => Promise.resolve(value()),
  hang: () => new Promise(() => undefined)
}

function settle<T>(DriverError: DriverErrorClass, fault: Fault, value: () => T): Promise<T> {
  if (typeof fault === "string" && fault in SIMPLE) {
    return SIMPLE[fault]!(value)
  }
  if (typeof fault === "object" && "delayMs" in fault) {
    return new Promise((resolve) => setTimeout(resolve, fault.delayMs)).then(() =>
      settle(DriverError, fault.then ?? "ok", value)
    )
  }
  if (fault === "sync_throw") {
    throw new TypeError("driver threw synchronously")
  }
  if (fault === "plain_error") {
    return Promise.reject(new Error("driver failed"))
  }
  if (fault === "reject_string") {
    return Promise.reject("driver rejected with a string")
  }
  if (fault === "malformed") {
    return Promise.resolve({} as T)
  }
  if (fault === "null_result") {
    return Promise.resolve(null as T)
  }
  return Promise.reject(new DriverError((fault as { kind: string }).kind))
}

export function makeWorld(arm: Arm, initial: Partial<Plan> = {}): World {
  const plan: Plan = { ...okPlan(), ...initial }
  const calls: Array<string> = []
  const counters = { charge: 0, refund: 0, reserve: 0 }
  let time = 1_700_000_000_000

  const requests: World["requests"] = []

  const seen: Record<string, number> = {}

  /** The fault of this call: the next list element, or the single fault. */
  const pick = (name: string, entry: Entry): Fault => {
    if (!Array.isArray(entry)) {
      return entry as Fault
    }
    const index = seen[name] ?? 0
    seen[name] = index + 1
    return entry[Math.min(index, entry.length - 1)] ?? "ok"
  }

  const run = <T>(name: string, key: string, entry: Entry, value: () => T, request?: unknown): Promise<T> => {
    calls.push(`${name}:${key}`)
    requests.push({ name, request })
    return settle(arm.DriverError, pick(name, entry), value)
  }

  const acquire = (customerId: string): Promise<boolean> => {
    const fault = plan.tryAcquire
    if (fault === "deny") {
      return run("rateLimiter.tryAcquire", customerId, "ok", () => false)
    }
    if (typeof fault === "object" && "value" in fault) {
      return run("rateLimiter.tryAcquire", customerId, "ok", () => fault.value as boolean)
    }
    return run("rateLimiter.tryAcquire", customerId, fault, () => true)
  }

  const drivers = {
    gateway: {
      charge: (r: { orderId: string }) =>
        run("gateway.charge", r.orderId, plan.charge, () => ({ chargeId: `ch_${++counters.charge}` }), r),
      refund: (r: { chargeId: string }) =>
        run("gateway.refund", r.chargeId, plan.refund, () => ({ refundId: `rf_${++counters.refund}` }), r)
    },
    inventory: {
      reserve: (r: { orderId: string }) =>
        run("inventory.reserve", r.orderId, plan.reserve, () => ({ reservationId: `res_${++counters.reserve}` })),
      release: (id: string) => run("inventory.release", id, plan.releaseById[id] ?? plan.release, () => undefined)
    },
    notifier: {
      sendReceipt: (r: { orderId: string }) => run("notifier.sendReceipt", r.orderId, plan.sendReceipt, () => undefined),
      sendCancellation: (r: { orderId: string }) =>
        run("notifier.sendCancellation", r.orderId, plan.sendCancellation, () => undefined)
    },
    rateLimiter: {
      tryAcquire: acquire
    },
    clock: { now: () => (time += 1000) }
  }

  return { app: arm.createApp(drivers), plan, calls, requests }
}

export const validOrder = {
  type: "placeOrder",
  customerId: "cust_1",
  email: "ada@example.com",
  items: [{ sku: "SKU-APPLE", qty: 2 }, { sku: "SKU-BREAD", qty: 1 }],
  cardToken: "tok_visa"
} as const

/** The error code of a failed response, or "ok". */
export const codeOf = (response: any): string => (response?.ok === true ? "ok" : response?.error?.code)

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const UNKNOWN_FAULTS: ReadonlyArray<Fault> = [
  "plain_error",
  "sync_throw",
  "reject_string",
  { kind: "kind_nobody_knows" }
]

export const MALFORMED_FAULTS: ReadonlyArray<Fault> = ["malformed", "null_result"]
