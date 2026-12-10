# Fastify Integration

The client and server plugins require **Fastify 5.x** (`^5.0.0`) and support all
four RPC modes from core. Fastify 3 and 4 are no longer supported.

## Installation

Install Fastify alongside the plugins you use:

::: code-group

```sh [npm]
npm add fastify@^5 @grpc.ts/fastify-client @grpc.ts/fastify-server
```

```sh [pnpm]
pnpm add fastify@^5 @grpc.ts/fastify-client @grpc.ts/fastify-server
```

```sh [yarn]
yarn add fastify@^5 @grpc.ts/fastify-client @grpc.ts/fastify-server
```

:::

## RPC handlers

| RPC mode | Server registration | Client result |
| --- | --- | --- |
| Unary | `addUnaryHandler` | Promise of the response |
| Client streaming | `addClientStreamingHandler` | `ClientWritableStream` with a response callback |
| Server streaming | `addServerStreamingHandler` | `ClientReadableStream` |
| Bidirectional streaming | `addBidiStreamingHandler` | `ClientDuplexStream` |

All four registration methods accept request and response type parameters.
Unary handlers can return a value or promise, or invoke their fourth argument,
`callback`. Streaming handlers receive native gRPC calls; client-streaming
handlers also receive a response callback. They may return `void` or
`Promise<void>` and own their stream writes and completion.

## Proto definition

Save this as `echo.proto` in the working directory of both example applications:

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

## Server Configuration

Register the plugin and await `app.ready()` before accessing its decorator.
Attach the gRPC handlers before starting the HTTP listener. The gRPC server uses
port `3010`; the Fastify HTTP listener uses port `3000`.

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

The `package` option on handler registration selects the proto package. Read
request metadata from `call.metadata` in streaming handlers, or from the second
argument of a unary handler.

## Client Configuration

Start the server above, then run this client application against it. It exercises
all four RPC modes and closes the client connections when finished. In an HTTP
application, keep the client registered for the application's lifetime and use
`app.grpcClient.getService()` inside your routes.

```ts
import Fastify from 'fastify';
import FastifyGrpcClient, {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  type ServiceClient,
  type ServiceError,
} from '@grpc.ts/fastify-client';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  send(request: IMessage): Promise<IMessage>;
  upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  watch(request: IMessage): ClientReadableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
}

const app = Fastify();

app.register(FastifyGrpcClient, {
  url: '127.0.0.1:3010',
  package: {
    packageName: 'echo.v1',
    protoPath: './echo.proto',
  },
});

try {
  await app.ready();

  const service = app.grpcClient.getService<IEchoClient>('Echo', {
    packageName: 'echo.v1',
  });

  if (!service) {
    throw new Error('Echo service is not configured');
  }

  const message = {
    text: 'hello',
  };

  console.log(await service.send(message));

  const upload = new Promise<IMessage | undefined>((resolve, reject) => {
    const stream = service.upload((error, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
    stream.write(message);
    stream.end(message);
  });

  console.log(await upload);

  for await (const response of service.watch(message)) {
    console.log(response);
  }

  const chat = service.chat();
  chat.write(message);
  chat.end(message);

  for await (const response of chat) {
    console.log(response);
  }
} finally {
  await app.close();
}
```

For your own services, use interfaces generated by the [CLI](../cli.md).
`getService()` selects the proto package with `packageName`. Unary methods return
promises; streaming methods retain core's native gRPC stream and callback APIs.

## Errors and stream completion

Core forwards errors thrown by a handler, including rejected handler promises,
to the client. Use the exported `status` constants when assigning a gRPC error
code. Handle unary failures by catching the returned promise, client-streaming
failures through the response callback, and response-stream failures through
stream error events or a `try`/`catch` around async iteration.

Errors thrown from later stream event listeners are outside the handler's
returned promise. Handle those errors explicitly through the call or callback.
Use `call.end()` to complete response streams and the callback to complete a
client-streaming response. For long-running streams, respect write backpressure
and cancellation events as you would with core's native gRPC streams.

## Exported types

| Package | Types |
| --- | --- |
| `@grpc.ts/fastify-server` | `TUnaryHandlerFunc`, `TClientStreamingHandler`, `TServerStreamingHandler`, `TBidiStreamingHandler`, `TUnaryCallback` |
| `@grpc.ts/fastify-server` | `ServerUnaryCall`, `ServerReadableStream`, `ServerWritableStream`, `ServerDuplexStream`, `ServiceError` |
| `@grpc.ts/fastify-client` | `ServiceClient`, `ClientReadableStream`, `ClientWritableStream`, `ClientDuplexStream`, `ServiceError`, `CallOptions` |

Both packages also export `status` and core helpers such as `createMetadata`.

## Lifecycle and named registrations

| Setting | Server | Client |
| --- | --- | --- |
| Connection name in configuration | `serverName` | `clientName` |
| Lookup | `getServer(name)` | `getService(service, { clientName, packageName })` |
| Default connection | Omit `serverName` | Omit `clientName` |
| Unknown connection | Throws an error | Returns `undefined` |

Register multiple connections using an array of configurations or repeated plugin
registrations with distinct names. Duplicate names within the same scope reject
startup. An unknown service also makes `getService()` return `undefined`; check
the result before calling it.

Each Fastify scope owns its registered gRPC clients and servers. Separate apps
and encapsulated plugin scopes can reuse the same names without sharing resources.
A child scope inherits its parent's decorator until it registers its own gRPC
plugin; that registration creates a separate registry.

Wait for `app.ready()` before accessing decorators outside a route or plugin.
Register gRPC handlers before `app.listen()` so HTTP requests cannot arrive before
the handlers are installed. `await app.close()` closes the scope's clients and
forcefully shuts down its servers, including active calls.

## Migrating from Fastify 3 or 4

Upgrade your application to Fastify 5 before using this major release of the
plugins. Both their peer dependencies and plugin compatibility checks require
`^5.0.0`.

Connection names must be unique within each scope. Code that relied on one
Fastify app sharing a registry with another app must register its own connections.
Handle missing client/service lookups as `undefined` and missing server lookups
as errors.
