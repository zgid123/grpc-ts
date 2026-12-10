# Fastify example

Requires **Fastify 5.x**. This example demonstrates an HTTP route calling a unary
gRPC handler. The integration also supports client streaming, server streaming,
and bidirectional streaming; see the [server](../../packages/fastify/server/README.md)
and [client](../../packages/fastify/client/README.md) READMEs for all four modes.

Generate typings from the repository root:

```sh
pnpm --filter @grpc.ts/cli build
pnpm --filter @examples/fastify gen-type
```

`grpc-cli.ts` sets `src: '../proto'` and selects `../proto/**/*.proto`. Paths are resolved from this example's working directory. Generated files preserve directories relative to `examples/proto`:

```text
examples/proto/example.proto        → src/protobufTypings/example.interface.ts
examples/proto/nested/example.proto → src/protobufTypings/nested/example.interface.ts
```

The two files share a basename and generate separate outputs. Imports of the nested message use `./nested/example.interface`.

## Run

From the repository root:

```sh
pnpm build
pnpm --filter @examples/fastify gen-type
pnpm --filter @examples/fastify dev
```

The gRPC server uses `localhost:3010`. The HTTP server selects an available port
starting at `3000`; open its `/` route to make a unary call. Check the Fastify log
for the selected HTTP port.
