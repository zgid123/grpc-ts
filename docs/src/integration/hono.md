# Hono Integration

On Node.js, Hono 5 can serve REST routes and native gRPC methods in the same application. Use `@grpc.ts/hono-server` to register protobuf methods as Hono POST routes. Use `@grpc.ts/hono-client` to call a gRPC service from a Hono route.

## Installation

Install the adapters your application uses. The following installs both for the Echo examples.

::: code-group

```sh [npm]
npm install hono@^5 @hono/node-server@^2.1.11 @grpc.ts/hono-server @grpc.ts/hono-client @bufbuild/protobuf@^2
```

```sh [pnpm]
pnpm add hono@^5 @hono/node-server@^2.1.11 @grpc.ts/hono-server @grpc.ts/hono-client @bufbuild/protobuf@^2
```

```sh [yarn]
yarn add hono@^5 @hono/node-server@^2.1.11 @grpc.ts/hono-server @grpc.ts/hono-client @bufbuild/protobuf@^2
```

:::

## RPC handlers

| RPC mode | Hono server response | gRPC client call |
| --- | --- | --- |
| Unary | `unaryHandler` returns one reply | `await echo.send(message)` |
| Server streaming | `serverStreamingHandler` awaits `send(reply)` for each reply | Iterate over `echo.watch(message)` |
| Client streaming | `clientStreamingHandler` reads requests and returns one reply | Write to `echo.upload(callback)`, then call `end()` |
| Bidirectional streaming | `bidiStreamingHandler` can send replies while reading requests | Read and write independently on `echo.chat()` |

## Proto definition

Save the following service as `echo.proto` in the working directory of both examples.

```proto
syntax = "proto3";
package echo.v1;

message Message { string text = 1; }
service Echo {
  rpc Send(Message) returns (Message);
  rpc Watch(Message) returns (stream Message);
  rpc Upload(stream Message) returns (Message);
  rpc Chat(stream Message) returns (stream Message);
}
```

The server uses a Protobuf-ES service descriptor. If you already generate descriptors, import yours directly. To generate `gen/echo_pb.ts` for this example, run these commands alongside `echo.proto`.

```sh
pnpm add -D @bufbuild/buf @bufbuild/protoc-gen-es@^2
pnpm exec buf generate echo.proto --template '{"version":"v2","plugins":[{"local":"protoc-gen-es","out":"gen","opt":"target=ts"}]}'
```

## Server Configuration

Use the helper for your RPC mode inside a Hono `.post()`. The method descriptor determines the protobuf request and response types. Unary and client-streaming callbacks take `(request, c, rpc)`. Server-streaming and bidirectional callbacks take `(request, send, c, rpc)`. Annotate `c` with your Hono context type for typed access to `c.var`. The RPC context provides the signal, headers, and trailers.

```ts
// echo-endpoint.ts
import {
  unaryHandler,
  serverStreamingHandler,
  clientStreamingHandler,
  bidiStreamingHandler,
} from '@grpc.ts/hono-server';
import { type Context, Hono } from 'hono';
import { Echo } from './gen/echo_pb.js';

export interface IEchoEnv {
  Variables: {
    requestId: string;
  };
}

export const echoEndpoint = new Hono<IEchoEnv>()
  .post(
    '/Send',
    unaryHandler(Echo.method.send, (request, c: Context<IEchoEnv>, rpc) => {
      rpc.responseHeader.set('x-request-id', c.var.requestId);
      return {
        text: request.text,
      };
    }),
  )
  .post(
    '/Watch',
    serverStreamingHandler(Echo.method.watch, async (request, send) => {
      await send(request);
      await send(request);
    }),
  )
  .post(
    '/Upload',
    clientStreamingHandler(Echo.method.upload, async (requests) => {
      const parts: string[] = [];

      for await (const request of requests) {
        parts.push(request.text);
      }

      return {
        text: parts.join(' '),
      };
    }),
  )
  .post(
    '/Chat',
    bidiStreamingHandler(Echo.method.chat, async (requests, send) => {
      for await (const request of requests) {
        await send({
          text: request.text,
        });
      }
    }),
  );
```

```ts
// routes.ts
import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { echoEndpoint, type IEchoEnv } from './echo-endpoint.js';

export const routes = new Hono<IEchoEnv>()
  .use('*', async (c, next) => {
    c.set('requestId', randomUUID());
    await next();
  })
  .route('/echo.v1.Echo', echoEndpoint);
```

Mount the group under the fully qualified protobuf service name. Parent middleware can authorize requests before dispatch. A native grpc-js client maps an HTTP 403 from the middleware to `PERMISSION_DENIED`. Inside the RPC implementation, throw a `ConnectError` to supply an explicit gRPC status and message.

Start the Node HTTP/2 listener with the mounted routes:

```ts
import { createServer } from 'node:http2';
import { serve } from '@hono/node-server';
import { routes } from './routes.js';

serve({
  fetch: routes.fetch,
  createServer,
  port: 3010,
});
```

## Client Configuration

Generate the client types from the same `echo.proto` used by the server. Install the CLI and the core types it references:

```sh
pnpm add -D @grpc.ts/cli @grpc.ts/core
```

```ts
// grpc-cli.ts
import type { IConfigProps } from '@grpc.ts/cli';

export default {
  paths: ['./echo.proto'],
} satisfies IConfigProps;
```

Run `pnpm exec gen-grpc-typing` from the directory containing `grpc-cli.ts`. The client loads the proto file at startup. The generated interface types its calls.

```ts
import {
  createHonoGrpcClient,
  type IGrpcClientEnv,
} from '@grpc.ts/hono-client';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import {
  ECHO,
  type IEcho,
  type IMessage,
  PACKAGE_NAME,
} from './protobufTypings/echo.interface.js';

const app = new Hono<IGrpcClientEnv>();
const client = await createHonoGrpcClient({
  url: '127.0.0.1:3010',
  package: {
    packageName: PACKAGE_NAME,
    protoPath: './echo.proto',
  },
});

app.use('/echo/*', client.middleware);
app.get('/echo/:text', async (c) => {
  const echo = c.var.grpcClient.getService<IEcho>(ECHO, {
    packageName: PACKAGE_NAME,
  });

  if (!echo) {
    throw new Error('Echo service is missing');
  }

  const message = {
    text: c.req.param('text'),
  };

  const sent = await echo.send(message);

  const watched: IMessage[] = [];

  for await (const reply of echo.watch(message)) {
    watched.push(reply);
  }

  const uploaded = await new Promise<IMessage>((resolve, reject) => {
    const upload = echo.upload((error, reply) => {
      if (error || !reply) {
        reject(error ?? new Error('Upload returned no reply'));
        return;
      }

      resolve(reply);
    });

    upload.write(message);
    upload.end(message);
  });

  const chat = echo.chat();
  chat.write(message);
  chat.end(message);

  const chatted: IMessage[] = [];

  for await (const reply of chat) {
    chatted.push(reply);
  }

  return c.json({
    sent,
    watched,
    uploaded,
    chatted,
  });
});

serve({
  fetch: app.fetch,
  port: 3000,
});
```

With both examples running, `curl http://localhost:3000/echo/hello` exercises all four RPC modes against the gRPC listener on port 3010. The JSON response contains one unary reply, two server-streamed replies, the combined upload, and two chat replies.

## Serve REST over HTTP/1.1 and gRPC over HTTP/2

The cleartext listener above uses HTTP/2. To accept both HTTP/1.1 and HTTP/2 on the same port, mount your REST routes alongside the RPC endpoints and let Node negotiate the protocol over TLS.

```ts
import { readFileSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import { serve } from '@hono/node-server';
import { routes } from './routes.js';

routes.get('/health', (c) => c.json({ status: 'ok' }));

serve({
  fetch: routes.fetch,
  createServer: createSecureServer,
  serverOptions: {
    key: readFileSync('./tls/key.pem'),
    cert: readFileSync('./tls/cert.pem'),
    allowHTTP1: true,
  },
  port: 8443,
});
```

`GET /health` accepts either protocol. Native gRPC clients call `/echo.v1.Echo/Send` over HTTP/2. Point the client at the hostname on the certificate, for example `localhost:8443`, and pass `credentials: ChannelCredentials.createSsl()` to `createHonoGrpcClient`. For a private CA, pass its PEM buffer to `createSsl`. Import `ChannelCredentials` from `@grpc.ts/hono-client`.

## Errors and stream completion

Throw a `ConnectError` with a gRPC `Code` to return an explicit failure. Use the RPC context's `signal` to cancel downstream work when a client disconnects or its deadline expires.

In an ordinary async streaming handler, await each `send(reply)`. Returning from the handler finishes the response stream. For an async generator implementation, use `serverStreamingGeneratorHandler` or `bidiStreamingGeneratorHandler` and yield each reply. On the client, `end()` finishes sending requests. A bidirectional client can continue reading replies after that point.

## Lifecycle and named registrations

Create the gRPC client once at startup and mount its middleware before the routes that use it. To select among multiple upstreams, pass an array of configurations to `createHonoGrpcClient` and use the matching `clientName` in `getService`. Call `client.close()` during application shutdown.

For whole-service registration, pass `{ routes(router) { … } }` to `createHonoGrpcServer` and mount `grpc.getServer()` at `/`. For named groups, pass an array of configurations with distinct `serverName` values and mount each group with `grpc.getServer(name)`. Groups sharing one listener need distinct protobuf method paths. The application owns the Node listener and its HTTP/2 sessions.
