gRPC Library for Javascript project.

# Usage

- [core](packages/core/README.md)

- [cli](packages/cli/README.md)

- [fastify-client](packages/fastify/client/README.md)

- [fastify-server](packages/fastify/server/README.md)

- [Hono client](packages/hono/client/README.md) and [Hono server](packages/hono/server/README.md) for Node.js. See the [Hono integration guide](docs/src/integration/hono.md) for setup and examples.

- [nestjs-client](packages/nestjs/client/README.md)

- [nestjs-server](packages/nestjs/server/README.md)

# Fastify

The Fastify client and server plugins require **Fastify 5.x** (`^5.0.0`).
Fastify 3 and 4 are no longer supported.

| RPC mode | Server handler | Client result |
| --- | --- | --- |
| Unary | `addUnaryHandler` | Promise |
| Client streaming | `addClientStreamingHandler` | Writable stream with response callback |
| Server streaming | `addServerStreamingHandler` | Readable stream |
| Bidirectional streaming | `addBidiStreamingHandler` | Duplex stream |

```sh
pnpm add fastify@^5 @grpc.ts/fastify-client @grpc.ts/fastify-server
```

See the [server examples](packages/fastify/server/README.md),
[client examples](packages/fastify/client/README.md), and
[Fastify integration guide](docs/src/integration/fastify.md).

# Releasing

Run `pnpm set-release` and commit the generated changeset with package changes.
The release workflow opens a version PR and publishes packages after it is merged.
