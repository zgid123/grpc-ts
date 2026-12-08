# @grpc.ts/nestjs-server

A custom NestJS transport for gRPC servers, built on `@grpc.ts/core`. Define RPC handlers in Nest controllers with support for unary, server-streaming, client-streaming, and bidirectional calls.

Requires **NestJS 12 or newer**. Nest guards, pipes, interceptors, exception filters, and request-scoped controllers run around your handlers.

## Installation

In an existing NestJS 12+ application:

```sh
pnpm add @grpc.ts/nestjs-server @nestjs/microservices
```

Keep `@nestjs/common`, `@nestjs/core`, and `@nestjs/microservices` on matching versions. For CommonJS applications, use Node.js 20.19+, 22.12+, or a newer supported release with `require(esm)` support.

## Quick start

This example starts a standalone gRPC server on port `50051`. Run the application from the project root so it can find `proto/echo.proto`.

### 1. Define the service

```proto
// proto/echo.proto
syntax = "proto3";

package example.v1;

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

### 2. Implement the handlers

```ts
// src/echo.controller.ts
import { Controller } from '@nestjs/common';
import {
  GrpcBidiStreamingMethod,
  GrpcClientStreamingMethod,
  GrpcServerStreamingMethod,
  GrpcUnaryMethod,
  type ServerDuplexStream,
  type ServerReadableStream,
  type ServerWritableStream,
  type TUnaryCallback,
} from '@grpc.ts/nestjs-server';

interface IMessage {
  text: string;
}

@Controller()
export class EchoController {
  @GrpcUnaryMethod({
    serviceName: 'Echo',
    rpcName: 'Send',
    options: {
      package: 'example.v1',
    },
  })
  public send(request: IMessage): IMessage {
    return request;
  }

  @GrpcServerStreamingMethod({
    serviceName: 'Echo',
    rpcName: 'Watch',
    options: {
      package: 'example.v1',
    },
  })
  public watch(call: ServerWritableStream<IMessage, IMessage>): void {
    call.write(call.request);
    call.end();
  }

  @GrpcClientStreamingMethod({
    serviceName: 'Echo',
    rpcName: 'Upload',
    options: {
      package: 'example.v1',
    },
  })
  public upload(
    call: ServerReadableStream<IMessage, IMessage>,
    callback: TUnaryCallback<IMessage>,
  ): void {
    const parts: string[] = [];
    call.on('data', (message: IMessage) => parts.push(message.text));
    call.on('end', () => {
      callback(null, {
        text: parts.join(''),
      });
    });
  }

  @GrpcBidiStreamingMethod({
    serviceName: 'Echo',
    rpcName: 'Chat',
    options: {
      package: 'example.v1',
    },
  })
  public chat(call: ServerDuplexStream<IMessage, IMessage>): void {
    call.on('data', (message: IMessage) => call.write(message));
    call.on('end', () => call.end());
  }
}
```

### 3. Register the controller

```ts
// src/app.module.ts
import { Module } from '@nestjs/common';

import { EchoController } from './echo.controller';

@Module({
  controllers: [EchoController],
})
export class AppModule {}
```

### 4. Start the server

```ts
// src/main.ts
import 'reflect-metadata';
import { resolve } from 'node:path';
import { GrpcServer } from '@grpc.ts/nestjs-server';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createMicroservice(
    AppModule,
    GrpcServer.createService({
      url: '0.0.0.0:50051',
      package: {
        packageName: 'example.v1',
        protoPath: resolve('proto/echo.proto'),
      },
    }),
  );

  app.enableShutdownHooks();

  await app.listen();
}

void bootstrap();
```

Use [`@grpc.ts/nestjs-client`](../client/README.md) to inject clients into another Nest application, or connect with any gRPC client using the same proto definition.

## Handler contracts

| Decorator | Arguments | How to respond |
| --- | --- | --- |
| `GrpcUnaryMethod` | `(request, metadata, call, callback)` | Return a response, a promise, or an Observable; alternatively invoke `callback(error, response)` |
| `GrpcServerStreamingMethod` | `(call)` | Write messages with `call.write()` and finish with `call.end()` |
| `GrpcClientStreamingMethod` | `(call, callback)` | Read incoming messages and invoke the callback with one response |
| `GrpcBidiStreamingMethod` | `(call)` | Read incoming messages, write responses, and end the response stream |

Unary handlers may omit trailing arguments they do not need. The full signature uses `Metadata`, `ServerUnaryCall<Request, Response>`, and `TUnaryCallback<Response>`, all exported by this package. An Observable unary response uses its last emitted value when it completes.

Streaming handlers follow core's raw gRPC call API. Read metadata from `call.metadata`; server-streaming requests are available as `call.request`. An Observable returned by a streaming handler executes through Nest, but its values are **not** automatically written to the response stream. The handler owns writes and completion.

For long-running streams, stop work when the call is cancelled and respect backpressure: when `call.write()` returns `false`, wait for `drain` before producing more responses. Cancellation unsubscribes the Nest Observable pipeline. Keep buffered request data bounded in production; the upload example above collects small messages for illustration.

## Routing options

Every handler decorator accepts the same options:

| Option | Meaning |
| --- | --- |
| `serviceName` | Required service name from the proto, such as `Echo` |
| `rpcName` | RPC name; defaults to the controller method name |
| `options.package` | Proto package containing the service, such as `example.v1`; omit for a proto without a package |
| `serverName` | Named server configuration to use; omit for the default server |

`rpcName` can differ from the controller method name without changing argument binding. Match `options.package` to the `packageName` loaded in the server configuration.

`GrpcServer.createService()` accepts either one configuration or an array. For multiple listeners, give each configuration a distinct `serverName` and select it in the corresponding decorators. Each configuration accepts `url`, `package`, optional `credentials`, `packageDefinitionOptions`, and channel `options`. The `package` field accepts one proto entry or an array.

## Nest integration and errors

Explicit parameter decorators retain their pipes, schemas, and argument extraction. For example, `@Payload()` can customize the unary request parameter. Use Nest's usual `@UseGuards()`, `@UsePipes()`, `@UseInterceptors()`, and `@UseFilters()` decorators on controllers or methods.

Throw a Nest `RpcException` with a gRPC status to return an error from a controller or guard:

```ts
import { status } from '@grpc.ts/nestjs-server';
import { RpcException } from '@nestjs/microservices';

throw new RpcException({
  code: status.INVALID_ARGUMENT,
  details: 'text is required',
});
```

The transport preserves status codes and details from Nest exception filters. Errors from asynchronous stream event listeners occur after the controller returns; handle them through the gRPC callback or call's error event.

## Using an existing HTTP application

For a hybrid application, attach the same transport configuration with `app.connectMicroservice()`:

```ts
const app = await NestFactory.create(AppModule);

app.connectMicroservice(
  GrpcServer.createService({
    url: '0.0.0.0:50051',
    package: {
      packageName: 'example.v1',
      protoPath: resolve('proto/echo.proto'),
    },
  }),
  {
    inheritAppConfig: true,
  },
);

app.enableShutdownHooks();

await app.startAllMicroservices();
await app.listen(3000);
```

`inheritAppConfig: true` shares the HTTP application's global pipes, guards, interceptors, and filters with the microservice. Ensure those components support RPC contexts.

## Startup and shutdown

Unknown server names, missing RPC methods, and mismatched streaming types reject startup and close servers created during that attempt. Duplicate server configuration names are rejected as well.

`app.close()` allows active calls up to five seconds to finish before forcing remaining calls closed. Enable shutdown hooks, as shown above, to run this cleanup on process termination signals.

## Upgrading

NestJS 10 and 11 are no longer supported. Upgrade the Nest packages together to version 12 or newer and install the `@nestjs/microservices` peer dependency.

Existing unary handlers keep their argument order. Add streaming handlers using the decorators above. See the [NestJS integration guide](../../../docs/src/integration/nestjs.md) for client configuration and further examples.
