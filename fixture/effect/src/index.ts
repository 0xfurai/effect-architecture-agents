import { Effect, Layer, ManagedRuntime } from "effect"
import type { App, Command, ErrorCode, Response } from "./api.js"
import { driverGatewayLayer } from "./adapters/driverGateway.js"
import { driverInventoryLayer } from "./adapters/driverInventory.js"
import { driverNotifierLayer } from "./adapters/driverNotifier.js"
import { inMemoryOrderRepositoryLayer, timeSourceLayer, warningLogLayer } from "./adapters/memory.js"
import type { AppError } from "./domain/errors.js"
import type { Order } from "./domain/order.js"
import type { Drivers } from "./drivers.js"
import type { Inventory, Notifier, OrderRepository, PaymentGateway, TimeSource, WarningLog } from "./ports/index.js"
import { cancelOrder, getOrder, shipOrder } from "./usecases/orderLifecycle.js"
import { placeOrder } from "./usecases/placeOrder.js"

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
      return error.detail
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
  }
}

const toFailure = (error: AppError): Response => ({
  ok: false,
  error: { code: CODES[error._tag], message: describe(error) }
})

const INTERNAL: Response = { ok: false, error: { code: "internal_error", message: "unexpected failure" } }

/** The services that the composition root must provide. */
type AppServices = PaymentGateway | Inventory | Notifier | TimeSource | OrderRepository | WarningLog

const dispatch = (command: Command): Effect.Effect<Order, AppError, AppServices> => {
  switch (command.type) {
    case "placeOrder":
      return placeOrder(command)
    case "getOrder":
      return getOrder(command.orderId)
    case "shipOrder":
      return shipOrder(command.orderId)
    case "cancelOrder":
      return cancelOrder(command.orderId)
  }
}

/** Composition root: builds the layers and runs the use cases. */
export function createApp(drivers: Drivers): App {
  const messages: Array<string> = []
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      driverGatewayLayer(drivers.gateway),
      driverInventoryLayer(drivers.inventory),
      driverNotifierLayer(drivers.notifier),
      timeSourceLayer(drivers.clock),
      inMemoryOrderRepositoryLayer,
      warningLogLayer(messages)
    )
  )

  return {
    handle: (command: Command): Promise<Response> =>
      runtime.runPromise(
        dispatch(command).pipe(
          Effect.map((value): Response => ({ ok: true, value })),
          Effect.catch((error) => Effect.succeed(toFailure(error))),
          // Last line of defense for a defect. Known failures never reach it.
          Effect.catchDefect(() => Effect.succeed(INTERNAL))
        )
      ),
    warnings: () => [...messages]
  }
}
