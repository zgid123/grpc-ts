---
"@grpc.ts/nestjs-client": major
---

Require NestJS 12 or newer and drop support for NestJS 10 and 11. Export native client stream types for server-streaming, client-streaming, and bidirectional calls.

Preserve client, package, and service identity in injection tokens to prevent collisions. Replace hardcoded tokens with `GrpcService` or `grpcClientToken`.

Simplify provider creation and use a typed shutdown hook to close each service with its correct receiver. Reject duplicate configuration names and make initialization all-or-nothing: clean up successful clients if another configuration fails and reject with an `AggregateError` identifying the failed configurations and preserving their causes.
