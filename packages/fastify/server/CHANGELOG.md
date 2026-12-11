# @grpc.ts/fastify-server

## 2.0.0

### Major Changes

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Require Fastify 5.x (`^5.0.0`) through plugin metadata and a peer dependency. Drop support for Fastify 3 and 4.
  
  Isolate gRPC registries and shutdown hooks by Fastify scope. Reject duplicate connection names instead of overwriting live resources. Return undefined for unknown clients and report unknown servers explicitly. Correct server batch configuration types and expose the existing streaming handler methods through the Fastify decorator.
  
  Re-export core's unary and streaming handler types, native server/client stream types, and status codes from the Fastify packages. Support typed unary responses and verify every RPC mode through real transport tests.

- [#10](https://github.com/zgid123/grpc-ts/pull/10) [`556db49`](https://github.com/zgid123/grpc-ts/commit/556db4965bd4556a457ca1141d6f365e17343d62) Thanks [@zgid123](https://github.com/zgid123)! - Fix adapter packaging by giving the private commons packages a version so pnpm can resolve their workspace references when packing the bundled adapters.
