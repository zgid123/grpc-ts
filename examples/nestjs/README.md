Example for NestJS.

Generate typings from the repository root:

```sh
pnpm --filter @grpc.ts/cli build
pnpm --filter @examples/nestjs gen-type
```

`grpc-cli.ts` sets `src: '../proto'` and selects `../proto/**/*.proto`. Paths are resolved from this example's working directory. Generated files preserve directories relative to `examples/proto`:

```text
examples/proto/example.proto        → protobufTypings/example.interface.ts
examples/proto/nested/example.proto → protobufTypings/nested/example.interface.ts
```

The two files share a basename and generate separate outputs. Imports of the nested message use `./nested/example.interface`.

## NestJS compatibility

This example uses NestJS 12.6.3. Run it on Node.js 20.19+, 22.12+, or a newer supported release.

## Run all four RPC types

The shared [`streams.proto`](../proto/streams.proto) defines `streaming.v1.StreamingService`:

| RPC | Type | Example behavior |
| --- | --- | --- |
| `Echo` | Unary | Returns the request |
| `Expand` | Server streaming | Returns two numbered responses |
| `Collect` | Client streaming | Joins two request texts into one response |
| `Chat` | Bidirectional streaming | Echoes each request on the response stream |

From the repository root:

```sh
pnpm build
pnpm --filter @examples/nestjs gen-type
pnpm --filter @examples/nestjs build
pnpm --filter @examples/nestjs start:prod
```

The app prints `Run on <port>` once the HTTP endpoint is ready. Request `/streams` using that port (normally `3000`):

```sh
curl http://localhost:3000/streams
```

This route makes real gRPC calls through the generated client and returns:

```json
{
  "unary": { "text": "hello" },
  "serverStreaming": [{ "text": "hello:1" }, { "text": "hello:2" }],
  "clientStreaming": { "text": "one,two" },
  "bidiStreaming": [{ "text": "one" }, { "text": "two" }]
}
```

Run one example at a time with the default addresses. Both use `localhost:3010` for gRPC; set `GRPC_URL` to use another address. The NestJS example also uses `localhost:3011` for its existing named server, configurable with `GRPC_NAMED_URL`.

The streaming demonstrations send only two messages. For production streams, bound buffered input, honor backpressure, handle deadlines and cancellation, and handle errors from asynchronous event listeners.

See [`StreamsController`](src/streams/streams.controller.ts) for the four Nest decorators and the HTTP client demonstration, and [`StreamsModule`](src/streams/streams.module.ts) for client registration.
