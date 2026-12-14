import type { Drivers } from "../src/drivers.js"

export interface FakeDrivers extends Drivers {
  /** Every driver call in order, for example "gateway.charge:ord_1". */
  readonly calls: Array<string>
}

export interface FakeOverrides {
  readonly gateway?: Partial<Drivers["gateway"]>
  readonly inventory?: Partial<Drivers["inventory"]>
  readonly notifier?: Partial<Drivers["notifier"]>
  readonly rateLimiter?: Partial<Drivers["rateLimiter"]>
  readonly clock?: Partial<Drivers["clock"]>
}

/** Drivers that always succeed, with optional overrides for each method. */
export function makeFakeDrivers(overrides: FakeOverrides = {}): FakeDrivers {
  const calls: Array<string> = []
  let charges = 0
  let refunds = 0
  let reservations = 0
  let time = 1_700_000_000_000

  const record = <A extends ReadonlyArray<unknown>, R>(name: string, key: (...args: A) => string, impl: (...args: A) => R) =>
    (...args: A): R => {
      calls.push(`${name}:${key(...args)}`)
      return impl(...args)
    }

  const gateway: Drivers["gateway"] = {
    charge: async () => ({ chargeId: `ch_${++charges}` }),
    refund: async () => ({ refundId: `rf_${++refunds}` }),
    ...overrides.gateway
  }
  const inventory: Drivers["inventory"] = {
    reserve: async () => ({ reservationId: `res_${++reservations}` }),
    release: async () => undefined,
    ...overrides.inventory
  }
  const notifier: Drivers["notifier"] = {
    sendReceipt: async () => undefined,
    sendCancellation: async () => undefined,
    ...overrides.notifier
  }
  const rateLimiter: Drivers["rateLimiter"] = {
    tryAcquire: async () => true,
    ...overrides.rateLimiter
  }
  const clock: Drivers["clock"] = {
    now: () => (time += 1000),
    ...overrides.clock
  }

  return {
    calls,
    gateway: {
      charge: record("gateway.charge", (r) => r.orderId, gateway.charge),
      refund: record("gateway.refund", (r) => r.chargeId, gateway.refund)
    },
    inventory: {
      reserve: record("inventory.reserve", (r) => r.orderId, inventory.reserve),
      release: record("inventory.release", (id) => id, inventory.release)
    },
    notifier: {
      sendReceipt: record("notifier.sendReceipt", (r) => r.orderId, notifier.sendReceipt),
      sendCancellation: record("notifier.sendCancellation", (r) => r.orderId, notifier.sendCancellation)
    },
    rateLimiter: {
      tryAcquire: record("rateLimiter.tryAcquire", (id) => id, rateLimiter.tryAcquire)
    },
    clock
  }
}
