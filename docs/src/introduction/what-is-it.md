# Introduction

@grpc.ts is a wrapper of @grpc/grpc-js which provides a simple usage.

## Features

### CLI

@grpc.ts provides a script to generate TypeScript typings via proto files.

### NestJS module

Provides a client and server modules for NestJS with a better typings and simple usage.

### Fastify plugin

Provides typed client and server plugins for **Fastify 5.x**, supporting unary,
client-streaming, server-streaming, and bidirectional-streaming RPCs.
See the [Fastify integration guide](../integration/fastify.md) for installation,
complete examples, and lifecycle behavior.

### Hono on Node.js

Mount gRPC methods in Hono endpoint modules or share a gRPC client through typed middleware. The [Hono integration guide](../integration/hono.md) covers all four RPC modes and serving REST and gRPC on one port.
