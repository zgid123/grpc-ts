---
"@grpc.ts/fastify-client": major
"@grpc.ts/fastify-server": major
"@grpc.ts/nestjs-client": major
"@grpc.ts/nestjs-server": major
---

Fix adapter packaging by giving the private commons packages a version so pnpm can resolve their workspace references when packing the bundled adapters.
