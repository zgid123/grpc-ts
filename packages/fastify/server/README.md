# @grpc.ts/fastify-server

A Fastify plugin for gRPC servers. Requires **Fastify 5.x** (`^5.0.0`);
Fastify 3 and 4 are no longer supported.

## Install

```sh
pnpm add fastify@^5 @grpc.ts/fastify-server
```

## Supported handlers

| RPC mode | Registration method |
| --- | --- |
| Unary | `addUnaryHandler` |
| Client streaming | `addClientStreamingHandler` |
| Server streaming | `addServerStreamingHandler` |
| Bidirectional streaming | `addBidiStreamingHandler` |

## Usage

Save this as `echo.proto` in your application's working directory:

```proto
syntax = "proto3";

package echo.v1;

message Message {
  string text = 1;
}

service Echo {
  rpc Send(Message) returns (Message);
  rpc Watch(Message) returns (stream Message);
  rpc Upload(stream Message) returns (Message);
  rpc Chat(stream Message) returns (stream Message);
}
```

Register the plugin, wait for it to initialize, then attach handlers before
starting the HTTP listener:

```ts
import Fastify from 'fastify';
import FastifyGrpcServer from '@grpc.ts/fastify-server';

interface IMessage {
  text: string;
}

const app = Fastify();

app.register(FastifyGrpcServer, {
  url: '127.0.0.1:3010',
  package: {
    packageName: 'echo.v1',
    protoPath: './echo.proto',
  },
});

await app.ready();

const server = app.grpcServer.getServer();
const options = {
  package: 'echo.v1',
};

server.addUnaryHandler<IMessage, IMessage>(
  'Echo',
  'Send',
  async (request) => request,
  options,
);

server.addClientStreamingHandler<IMessage, IMessage>(
  'Echo',
  'Upload',
  (call, callback) => {
    const chunks: string[] = [];
    call.on('data', (message: IMessage) => chunks.push(message.text));
    call.on('end', () => {
      callback(null, {
        text: chunks.join(''),
      });
    });
  },
  options,
);

server.addServerStreamingHandler<IMessage, IMessage>(
  'Echo',
  'Watch',
  (call) => {
    call.write(call.request);
    call.end();
  },
  options,
);

server.addBidiStreamingHandler<IMessage, IMessage>(
  'Echo',
  'Chat',
  (call) => {
    call.on('data', (message: IMessage) => call.write(message));
    call.on('end', () => call.end());
  },
  options,
);

await app.listen({
  port: 3000,
});
```

Unary handlers can return a value or promise, or use their fourth argument,
`callback`. Streaming handlers receive native gRPC calls and may be async.
Client-streaming handlers also receive a response callback. Core propagates
thrown handler errors to clients.

## Types and lifecycle

The package exports `TUnaryHandlerFunc`, `TClientStreamingHandler`,
`TServerStreamingHandler`, `TBidiStreamingHandler`, `TUnaryCallback`, native
`Server*` call types, and `status` for gRPC status codes.

Use `serverName` in configuration and `getServer(name)` for named servers.
Configuration arrays and repeated registrations with distinct names are supported.
Duplicate names in the same scope reject startup; an unknown server name throws.
Each Fastify scope owns its registrations. `await app.close()` forcefully shuts
down its gRPC servers.

See the [client README](../client/README.md) for calls to these handlers and the
[Fastify integration guide](../../../docs/src/integration/fastify.md) for details.
