import type { App, Command, ErrorCode, Response } from "./api.js"
import { makeDriverGateway } from "./adapters/driverGateway.js"
import { makeDriverInventory } from "./adapters/driverInventory.js"
import { makeDriverNotifier } from "./adapters/driverNotifier.js"
import { makeInMemoryOrderRepository, makeInMemoryWarningLog } from "./adapters/memory.js"
import type { AppError } from "./domain/errors.js"
import type { Order } from "./domain/order.js"
import type { Drivers } from "./drivers.js"
import { assertNever } from "./result.js"
import type { Result } from "./result.js"
import { cancelOrder, getOrder, shipOrder } from "./usecases/orderLifecycle.js"
import { placeOrder } from "./usecases/placeOrder.js"
import type { PlaceOrderDeps } from "./usecases/placeOrder.js"

/** The compiler rejects this table when an `AppError` has no code. */
const CODES: { readonly [Tag in AppError["_tag"]]: ErrorCode } = {
  ValidationFailed: "validation_failed",
  UnknownSku: "unknown_sku",
  OutOfStock: "out_of_stock",
  PaymentDeclined: "payment_declined",
  ServiceUnavailable: "service_unavailable",
  OrderNotFound: "order_not_found",
  InvalidState: "invalid_state",
  Unexpected: "internal_error"
}

function describe(error: AppError): string {
  switch (error._tag) {
    case "ValidationFailed":
    case "Unexpected":
      return error.message
    case "UnknownSku":
      return `unknown sku: ${error.sku}`
    case "OutOfStock":
      return "an item is out of stock"
    case "PaymentDeclined":
      return `payment declined: ${error.reason}`
    case "ServiceUnavailable":
      return `${error.service} is unavailable`
    case "OrderNotFound":
      return `order not found: ${error.orderId}`
    case "InvalidState":
      return `cannot ${error.action} an order that is ${error.status}`
    default:
      return assertNever(error)
  }
}

function toResponse(result: Result<Order, AppError>): Response {
  if (result.ok) {
    return result
  }
  return { ok: false, error: { code: CODES[result.error._tag], message: describe(result.error) } }
}

/** Composition root: builds the adapters and wires the use cases. */
export function createApp(drivers: Drivers): App {
  const deps: PlaceOrderDeps = {
    gateway: makeDriverGateway(drivers.gateway),
    inventory: makeDriverInventory(drivers.inventory),
    notifier: makeDriverNotifier(drivers.notifier),
    time: drivers.clock,
    orders: makeInMemoryOrderRepository(),
    warnings: makeInMemoryWarningLog()
  }

  const dispatch = (command: Command): Promise<Result<Order, AppError>> => {
    switch (command.type) {
      case "placeOrder":
        return placeOrder(deps, command)
      case "getOrder":
        return getOrder(deps.orders, command.orderId)
      case "shipOrder":
        return shipOrder(deps.orders, command.orderId)
      case "cancelOrder":
        return cancelOrder(deps, command.orderId)
    }
  }

  return {
    async handle(command: Command): Promise<Response> {
      try {
        return toResponse(await dispatch(command))
      } catch {
        // Last line of defense for a defect. Known failures never reach it.
        return { ok: false, error: { code: "internal_error", message: "unexpected failure" } }
      }
    },
    warnings: () => deps.warnings.all()
  }
}
