---
"@grpc.ts/core": minor
"@grpc.ts/cli": minor
"@grpc.ts/fastify-client": major
"@grpc.ts/fastify-server": major
"@grpc.ts/nestjs-client": major
"@grpc.ts/nestjs-server": major
---

Add server-streaming, client-streaming, and bidirectional-streaming RPC handlers to core. Streaming client methods preserve native grpc-js streams, while unary methods and their aliases return promises. Scope handler registration to each server and validate RPC shapes. Handle asynchronous unary callbacks, thrown errors, and rejected promises with first-completion-wins semantics.

Generate typed streaming client methods and their metadata/options overloads in the CLI. Resolve response message types across packages and deduplicate generated imports and method aliases.

Breaking change for Fastify and NestJS client/server initialization: reject duplicate configuration names and make initialization all-or-nothing. If any initialization fails, clean up successful resources and reject with an `AggregateError` whose entries identify the configuration and preserve the original error as `cause`. Applications must handle initialization failure instead of relying on partially initialized clients or servers.
