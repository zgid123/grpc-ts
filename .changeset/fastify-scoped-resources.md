---
"@grpc.ts/fastify-client": major
"@grpc.ts/fastify-server": major
---

Require Fastify 5.x (`^5.0.0`) through plugin metadata and a peer dependency. Drop support for Fastify 3 and 4.

Isolate gRPC registries and shutdown hooks by Fastify scope. Reject duplicate connection names instead of overwriting live resources. Return undefined for unknown clients and report unknown servers explicitly. Correct server batch configuration types and expose the existing streaming handler methods through the Fastify decorator.

Re-export core's unary and streaming handler types, native server/client stream types, and status codes from the Fastify packages. Support typed unary responses and verify every RPC mode through real transport tests.
