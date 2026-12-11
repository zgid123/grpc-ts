# @grpc.ts/nestjs-client

## 2.0.0

### Major Changes

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Require NestJS 12 or newer and drop support for NestJS 10 and 11. Export native client stream types for server-streaming, client-streaming, and bidirectional calls.
  
  Preserve client, package, and service identity in injection tokens to prevent collisions. Replace hardcoded tokens with `GrpcService` or `grpcClientToken`.
  
  Simplify provider creation and use a typed shutdown hook to close each service with its correct receiver. Reject duplicate configuration names and make initialization all-or-nothing: clean up successful clients if another configuration fails and reject with an `AggregateError` identifying the failed configurations and preserving their causes.

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Fix adapter packaging by giving the private commons packages a version so pnpm can resolve their workspace references when packing the bundled adapters.
