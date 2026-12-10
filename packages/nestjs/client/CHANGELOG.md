# @grpc.ts/nestjs-client

## 2.0.0

### Major Changes

- [#8](https://github.com/zgid123/grpc-ts/pull/8) [`07ea468`](https://github.com/zgid123/grpc-ts/commit/07ea468d47814aa47bcbb5d17246f444e3603ecc) Thanks [@zgid123](https://github.com/zgid123)! - Require NestJS 12 or newer and drop support for NestJS 10 and 11. Export native client stream types for server-streaming, client-streaming, and bidirectional calls.
  
  Preserve client, package, and service identity in injection tokens to prevent collisions. Replace hardcoded tokens with `GrpcService` or `grpcClientToken`.
  
  Simplify provider creation and use a typed shutdown hook to close each service with its correct receiver. Reject duplicate configuration names and make initialization all-or-nothing: clean up successful clients if another configuration fails and reject with an `AggregateError` identifying the failed configurations and preserving their causes.

### Patch Changes

- Updated dependencies [[`4c9efb7`](https://github.com/zgid123/grpc-ts/commit/4c9efb7f22501dbb13ad24f40599008be0413c34)]:
  - @grpc.ts/core@1.2.0
