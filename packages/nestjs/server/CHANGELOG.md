# @grpc.ts/nestjs-server

## 2.0.0

### Major Changes

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Require NestJS 12 or newer and add `@nestjs/microservices` 12+ as a peer dependency. Support unary, server-streaming, client-streaming, and bidirectional RPCs using core's handler contracts, with corresponding decorators and stream types.
  
  Use Nest's microservice decorators, preserve explicit parameter metadata, and fix argument binding when an RPC name differs from its controller method. Preserve gRPC status errors from Nest filters and unsubscribe observable pipelines on cancellation.
  
  Reject duplicate configuration names and make initialization all-or-nothing. Clean up successful servers if another configuration fails and reject with an `AggregateError` identifying the failed configurations and preserving their causes. Reject startup on handler registration failures and release bound servers.
  
  Allow five seconds for active calls to finish during shutdown. Concurrent shutdown calls wait for the same operation. Remove obsolete pattern-normalization helpers.

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Fix adapter packaging by giving the private commons packages a version so pnpm can resolve their workspace references when packing the bundled adapters.
