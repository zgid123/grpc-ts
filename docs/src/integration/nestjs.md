# NestJS Integration

Requires NestJS 12 or newer. NestJS 10 and 11 are no longer supported.

## Installation

::: code-group

```sh [npm]
npm add @grpc.ts/nestjs-client @grpc.ts/nestjs-server
```

```sh [pnpm]
pnpm add @grpc.ts/nestjs-client @grpc.ts/nestjs-server
```

```sh [yarn]
yarn add @grpc.ts/nestjs-client @grpc.ts/nestjs-server
```

:::

## Enable Hybrid App

```ts
// main.ts

import detect from 'detect-port';
import { NestFactory } from '@nestjs/core';
import { GrpcServer } from '@grpc.ts/nestjs-server';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.connectMicroservice(
    GrpcServer.createService([
      {
        url: 'localhost:3010',
        package: [
          {
            packageName: 'example.v1',
            protoPath: '../proto/example.proto',
          },
        ],
        packageDefinitionOptions: {
          oneofs: true,
          longs: String,
          enums: String,
          defaults: true,
        },
        options: {
          keepaliveTimeMs: 5_000,
        },
      },
    ]),
  );

  const port = await detect(3_000);
  await app.startAllMicroservices();
  await app.listen(port);

  console.log(`Run on ${port}`);
}

bootstrap();
```

## Server Configuration

```ts
// server.controller.ts

import { Controller } from '@nestjs/common';
import {
  GrpcUnaryMethod,
  dateToGrpcTimestamp,
  type Metadata,
  type ServerUnaryCall,
} from '@grpc.ts/nestjs-server';

@Controller()
export class ServerController {
  @GrpcUnaryMethod({
    serviceName: 'ExampleService',
    options: {
      package: 'example.v1',
    },
  })
  public async sendMessage(
    request: any,
    metadata: Metadata,
    _call: ServerUnaryCall<unknown, unknown>,
  ): Promise<any> {
    console.log('from sendMessage');
    console.log('request', request);
    console.log('metadata', metadata);

    return {
      message: {
        message: 'hola',
        createdAt: dateToGrpcTimestamp(new Date()),
      },
    };
  }
}
```

```ts
// server.module.ts

import { Module } from '@nestjs/common';

import { ServerController } from './server.controller';

@Module({
  controllers: [ServerController],
})
export class ServerModule {}
```

## Client Configuration

```ts
// client.controller.ts

import { Controller, Get } from '@nestjs/common';
import {
  GrpcService,
  createMetadata,
  dateToGrpcTimestamp,
} from '@grpc.ts/nestjs-client';

@Controller('/client')
export class ClientController {
  constructor(
    @GrpcService({
      packageName: 'example.v1',
      serviceName: 'ExampleService',
    })
    private readonly exampleService: any,
  ) {}

  @Get()
  public async sendMessage(): Promise<string> {
    this.exampleService
      .sendMessage(
        {
          message: 'hello',
          createdAt: dateToGrpcTimestamp(new Date()),
        },
        createMetadata({
          meta: 'test',
        }),
      )
      .then((data) => {
        console.log(data);
      })
      .catch((err) => {
        console.log('err', err);
      });

    return 'Ok!';
  }
}
```

```ts
// client.module.ts

import { Module } from '@nestjs/common';
import { GrpcClient } from '@grpc.ts/nestjs-client';

import { ClientController } from './client.controller';

@Module({
  imports: [
    GrpcClient.register([
      {
        url: 'localhost:3010',
        package: [
          {
            packageName: 'example.v1',
            protoPath: '../proto/example.proto',
          },
        ],
        packageDefinitionOptions: {
          oneofs: true,
          longs: String,
          enums: String,
          defaults: true,
        },
        options: {
          keepaliveTimeMs: 5_000,
        },
      },
    ]),
  ],
  controllers: [ClientController],
})
export class ClientModule {}
```

## Streaming RPCs

All four core handler types are available through Nest decorators. The client injected by `@GrpcService()` exposes the same API as the core client.

| RPC type | Server decorator | Controller arguments | Client result |
| --- | --- | --- | --- |
| Unary | `@GrpcUnaryMethod()` | `(request, metadata, call, callback)` | Promise of the response |
| Server streaming | `@GrpcServerStreamingMethod()` | `(call)` | `ClientReadableStream<Response>` |
| Client streaming | `@GrpcClientStreamingMethod()` | `(call, callback)` | `ClientWritableStream<Request>`; response delivered to callback |
| Bidirectional | `@GrpcBidiStreamingMethod()` | `(call)` | `ClientDuplexStream<Request, Response>` |

Every decorator accepts `serviceName`, optional `rpcName`, optional `serverName`, and `options.package`. `rpcName` may differ from the controller method name. Use `serverName` to select a named server in `GrpcServer.createService()`.

For a service containing `Watch(Message) returns (stream Message)`, `Upload(stream Message) returns (Message)`, and `Chat(stream Message) returns (stream Message)`:

```ts
import { Controller } from '@nestjs/common';
import {
  GrpcServerStreamingMethod,
  GrpcClientStreamingMethod,
  GrpcBidiStreamingMethod,
  type ServerWritableStream,
  type ServerReadableStream,
  type ServerDuplexStream,
  type TUnaryCallback,
} from '@grpc.ts/nestjs-server';

interface IMessage {
  text: string;
}

@Controller()
export class StreamingController {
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

Streaming controllers own writes and completion: use `call.write()` / `call.end()` for response streams and the callback for client-streaming responses. Read metadata from `call.metadata`. Respect `write()` backpressure and the call's cancellation events when producing long-running streams, just as with core. Returning an Observable runs the Nest pipeline to completion; its emitted values are **not** automatically written to a response stream. Cancellation unsubscribes the pipeline.

Explicit parameter decorators and their pipes or schemas are preserved. For example, unary `@Payload()` can override the default request argument. Guards, interceptors, exception filters, and request-scoped controllers run through Nest. Throw `RpcException({ code, details })` to return a gRPC status from a controller or guard. Handle errors from asynchronous stream event listeners explicitly through the call/callback; they occur after the controller has returned.

## Startup and shutdown

Invalid server names, missing RPC methods, and mismatched streaming types reject application startup and close servers created during that attempt. Shutdown allows active calls up to five seconds to complete, then forcefully closes remaining calls.

## Migrating existing integrations

- Install NestJS 12+ `@nestjs/common`, `@nestjs/core`, and `@nestjs/microservices`. The server now uses Nest's public microservice decorators and declares `@nestjs/microservices` as a peer dependency.
- Use `@GrpcService()` or `grpcClientToken()` for injection. The token format changed to preserve client, package, and service identity without collisions; replace hardcoded `grpc::...` strings.
