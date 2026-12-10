# @grpc.ts/fastify-server

## 2.0.0

### Major Changes

- [#9](https://github.com/zgid123/grpc-ts/pull/9) [`1df5125`](https://github.com/zgid123/grpc-ts/commit/1df5125cd98cba294a9656ef816a93badcee5abf) Thanks [@zgid123](https://github.com/zgid123)! - Require Fastify 5.x (`^5.0.0`) through plugin metadata and a peer dependency. Drop support for Fastify 3 and 4.
  
  Isolate gRPC registries and shutdown hooks by Fastify scope. Reject duplicate connection names instead of overwriting live resources. Return undefined for unknown clients and report unknown servers explicitly. Correct server batch configuration types and expose the existing streaming handler methods through the Fastify decorator.
  
  Re-export core's unary and streaming handler types, native server/client stream types, and status codes from the Fastify packages. Support typed unary responses and verify every RPC mode through real transport tests.

### Patch Changes

- Updated dependencies [[`4c9efb7`](https://github.com/zgid123/grpc-ts/commit/4c9efb7f22501dbb13ad24f40599008be0413c34)]:
  - @grpc.ts/core@1.2.0
