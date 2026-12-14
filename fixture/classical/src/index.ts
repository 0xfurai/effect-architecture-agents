import type { App, Command, Response } from "./api.js"
import { DriverPaymentGateway } from "./adapters/driverGateway.js"
import { DriverInventory } from "./adapters/driverInventory.js"
import { DriverNotifier } from "./adapters/driverNotifier.js"
import { InMemoryOrderRepository, InMemoryWarningLog } from "./adapters/memory.js"
import { AppError } from "./domain/errors.js"
import type { Order } from "./domain/order.js"
import type { Drivers } from "./drivers.js"
import { CancelOrder, GetOrder, ShipOrder } from "./usecases/orderLifecycle.js"
import { PlaceOrder } from "./usecases/placeOrder.js"

function toFailure(error: unknown): Response {
  if (error instanceof AppError) {
    return { ok: false, error: { code: error.code, message: error.message } }
  }
  return { ok: false, error: { code: "internal_error", message: "unexpected failure" } }
}

/** Composition root: builds the adapters and wires the use cases. */
export function createApp(drivers: Drivers): App {
  const orders = new InMemoryOrderRepository()
  const warnings = new InMemoryWarningLog()
  const inventory = new DriverInventory(drivers.inventory)
  const placeOrder = new PlaceOrder({
    gateway: new DriverPaymentGateway(drivers.gateway),
    inventory,
    notifier: new DriverNotifier(drivers.notifier),
    time: drivers.clock,
    orders,
    warnings
  })
  const getOrder = new GetOrder(orders)
  const shipOrder = new ShipOrder(orders)
  const cancelOrder = new CancelOrder(orders, inventory)

  const dispatch = (command: Command): Promise<Order> => {
    switch (command.type) {
      case "placeOrder":
        return placeOrder.execute(command)
      case "getOrder":
        return getOrder.execute(command.orderId)
      case "shipOrder":
        return shipOrder.execute(command.orderId)
      case "cancelOrder":
        return cancelOrder.execute(command.orderId)
    }
  }

  return {
    async handle(command: Command): Promise<Response> {
      try {
        return { ok: true, value: await dispatch(command) }
      } catch (error) {
        return toFailure(error)
      }
    },
    warnings: () => warnings.all()
  }
}
