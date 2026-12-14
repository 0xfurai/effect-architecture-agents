# Payments service

A small order and payment service. Callers build it with `createApp(drivers)` from
`src/index.ts` and send commands to `app.handle`. The boundary types are in `src/api.ts`.
`src/drivers.ts` mirrors third-party SDK packages. Do not change it.

Commands: `npm run typecheck` and `npm test`.

## Service rules

1. `app.handle` never rejects. Every failure is a response with `ok: false` and an error
   code.
2. Driver failures map to error codes as follows:
   - a `DriverError` with a kind that ends in `_unavailable`, or the kind `timeout`, is
     `service_unavailable`;
   - a `DriverError` kind with a business meaning has its own code (for example
     `card_declined` is `payment_declined`);
   - every other failure is `internal_error`. This includes an unknown kind, an error that
     is not a `DriverError`, and a result that does not have the declared type.
3. A failed command changes no stored order.
4. A failed command leaves nothing behind in external systems. When a later step fails,
   undo the earlier steps (for example, release the reserved stock). When the undo fails,
   record the warning `<driver>.<method> failed: <id>` and keep the original error.
5. Notifications are best effort. A failed notification does not fail the command. Record
   the warning `notifier.<method> failed: <orderId>`.

## Architecture

- The service uses the Effect library, version 4 (`effect` in `package.json`).
- Errors are `Schema.TaggedError` classes (`src/domain/errors.ts`). Effects list their
  failures in the error channel.
- Ports are `Context.Service` classes in `src/ports`. Adapters in `src/adapters` are
  layers that implement them over the drivers and translate driver failures to tagged
  errors.
- Use cases are `Effect.fn` functions in `src/usecases`. They get their ports from the
  context. `createApp` in `src/index.ts` is the composition root: it builds the layers,
  runs the effects, and maps each error tag to a response code.
