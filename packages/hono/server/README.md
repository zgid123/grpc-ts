# @grpc.ts/hono-server

Mount native gRPC methods as Hono POST routes on Node.js. Hono middleware and ordinary HTTP endpoints share the application's HTTP/2 listener.

```sh
pnpm add hono@^5 @hono/node-server@^2.1.11 @grpc.ts/hono-server @bufbuild/protobuf@^2
```

## Supported handlers

Every successful RPC finishes with gRPC status `OK`. The number of response **messages** depends on the RPC mode. The adapter encodes the replies your handler returns or sends and writes the final status for you.

| Hono route helper        | Example  | How the server responds                                                                                |
| ------------------------ | -------- | ------------------------------------------------------------------------------------------------------ |
| `unaryHandler`           | `Send`   | Return one response message for one request.                                                           |
| `serverStreamingHandler` | `Watch`  | Use `await send(reply)` for each response. Returning from the async function finishes the stream.      |
| `clientStreamingHandler` | `Upload` | Read the request stream and return one response for the whole RPC.                                     |
| `bidiStreamingHandler`   | `Chat`   | Use `await send(reply)` while reading requests. Returning from the async function finishes the stream. |

For an RPC declared to return `google.protobuf.Empty`, return `{}` as the unary response message. To finish with an error, throw a `ConnectError` with the appropriate gRPC status code.

## Define the Echo service

Define the service in `echo.proto`.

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

## Split RPCs into Hono endpoint modules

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

## Optional generator handlers

Use `serverStreamingGeneratorHandler` or `bidiStreamingGeneratorHandler` when your implementation produces an async iterable. Each `yield` supplies one response. For example:

```ts
import {
  serverStreamingGeneratorHandler,
  bidiStreamingGeneratorHandler,
} from '@grpc.ts/hono-server';
import { Hono } from 'hono';
import { Echo } from './gen/echo_pb.js';

export const streamingRoutes = new Hono()
  .post(
    '/Watch',
    serverStreamingGeneratorHandler(
      Echo.method.watch,
      async function* (message) {
        yield message;
        yield message;
      },
    ),
  )
  .post(
    '/Chat',
    bidiStreamingGeneratorHandler(Echo.method.chat, async function* (messages) {
      yield* messages;
    }),
  );
```

## Registering a whole service with Connect

The `createHonoGrpcServer` API also accepts Connect service implementations. Its streaming-response methods use Connect's async iterable contract.

```ts
import { createServer } from 'node:http2';
import { createHonoGrpcServer } from '@grpc.ts/hono-server';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { Echo } from './gen/echo_pb.js';

const app = new Hono();
const grpc = createHonoGrpcServer({
  routes(router) {
    router.service(Echo, {
      send(message) {
        return message;
      },
      async *watch(message) {
        yield message;
        yield message;
      },
      async upload(messages) {
        const parts: string[] = [];

        for await (const message of messages) {
          parts.push(message.text);
        }

        return {
          text: parts.join(' '),
        };
      },
      async *chat(messages) {
        yield* messages;
      },
    });
  },
});

app.use('/echo.v1.Echo/*', async (c, next) => {
  console.info(c.req.path);
  await next();
});
app.route('/', grpc.getServer());
app.get('/health', (c) => c.text('healthy'));

const server = serve({
  fetch: app.fetch,
  createServer,
  port: 3010,
});
```

Native clients call each method at `/echo.v1.Echo/<Method>`. Mount at the root to preserve protobuf method paths. The example uses cleartext HTTP/2. Configure TLS on the Node listener when required. The application owns shutdown of the returned Node server and its HTTP/2 sessions.

Use the handler context for cancellation, deadlines, response headers, and trailers. Register Hono middleware before mounting the RPC routes and leave the request body available for the gRPC transport.

The example passes one unnamed configuration, selected by `grpc.getServer()`. For multiple groups, pass an array of `{ serverName, routes }` configurations and mount each group with `app.route('/', grpc.getServer(name))`. An omitted name selects the default group. Groups mounted on the same application must use distinct RPC paths.
