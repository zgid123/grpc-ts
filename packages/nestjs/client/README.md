# @grpc.ts/nestjs-client

A NestJS dynamic module for injecting gRPC clients, built on `@grpc.ts/core`. Unary methods return promises; streaming methods expose native gRPC readable, writable, and duplex streams.

Requires **NestJS 12 or newer**. Use it with [`@grpc.ts/nestjs-server`](../server/README.md) or any gRPC server implementing the same proto service.

## Installation

In an existing NestJS 12+ application:

```sh
pnpm add @grpc.ts/nestjs-client
```

Keep your application's `@nestjs/common` and `@nestjs/core` versions aligned. For CommonJS applications, use Node.js 20.19+, 22.12+, or a newer supported release with `require(esm)` support.

## Quick start

This example connects to the server in the [NestJS server README](../server/README.md#quick-start) at `localhost:50051`. Run the application from the project root so it can find `proto/echo.proto`.

### 1. Define the service

The client and server must use compatible proto definitions:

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

### 2. Describe the client API

These types describe the service above. For larger APIs, use [`@grpc.ts/cli`](../../cli/README.md) to generate typings from your proto files.

```ts
// src/echo.interface.ts
import type {
  CallOptions,
  ClientDuplexStream,
  ClientReadableStream,
  ClientWritableStream,
  Metadata,
  ServiceError,
} from '@grpc.ts/nestjs-client';

export interface IMessage {
  text: string;
}

export interface IEchoService {
  send(
    request: IMessage,
    metadata?: Metadata,
    options?: CallOptions,
  ): Promise<IMessage>;
  watch(
    request: IMessage,
    metadata?: Metadata,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
}
```

This interface lists the overloads used below. Streaming methods also retain the native gRPC metadata and call-options overloads.

### 3. Inject the service

```ts
// src/echo.client.ts
import { Injectable } from '@nestjs/common';
import {
  createMetadata,
  GrpcService,
  type ClientDuplexStream,
  type ClientReadableStream,
} from '@grpc.ts/nestjs-client';

import type { IEchoService, IMessage } from './echo.interface';

@Injectable()
export class EchoClient {
  readonly #echo: IEchoService;

  constructor(
    @GrpcService({
      serviceName: 'Echo',
      packageName: 'example.v1',
    })
    echo: IEchoService,
  ) {
    this.#echo = echo;
  }

  public send(request: IMessage): Promise<IMessage> {
    return this.#echo.send(
      request,
      createMetadata({
        'x-request-id': 'example-request',
      }),
      {
        deadline: Date.now() + 5_000,
      },
    );
  }

  public watch(request: IMessage): ClientReadableStream<IMessage> {
    return this.#echo.watch(request);
  }

  public upload(request: IMessage): Promise<IMessage> {
    return new Promise((resolve, reject) => {
      const stream = this.#echo.upload((error, response) => {
        if (error) {
          reject(error);
          return;
        }

        if (!response) {
          reject(new Error('Upload returned no response'));
          return;
        }

        resolve(response);
      });
      stream.end(request);
    });
  }

  public chat(): ClientDuplexStream<IMessage, IMessage> {
    return this.#echo.chat();
  }
}
```

### 4. Register the client module

```ts
// src/app.module.ts
import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { GrpcClient } from '@grpc.ts/nestjs-client';

import { EchoClient } from './echo.client';

@Module({
  imports: [
    GrpcClient.register({
      url: 'localhost:50051',
      package: {
        packageName: 'example.v1',
        protoPath: resolve('proto/echo.proto'),
      },
    }),
  ],
  providers: [EchoClient],
  exports: [EchoClient],
})
export class AppModule {}
```

`GrpcClient.register()` returns a promise of a dynamic module. Nest accepts it directly in `imports`. Import this module wherever you need its exported `EchoClient` provider.

### 5. Call the server

This standalone application context exercises all four RPC types:

```ts
// src/main.ts
import 'reflect-metadata';
import { once } from 'node:events';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { EchoClient } from './echo.client';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  app.enableShutdownHooks();

  try {
    const client = app.get(EchoClient);
    const request = {
      text: 'hello',
    };

    console.log(await client.send(request));

    for await (const response of client.watch(request)) {
      console.log(response);
    }

    console.log(await client.upload(request));

    const stream = client.chat();
    const finished = once(stream, 'end');
    stream.on('data', (response) => console.log(response));
    stream.end(request);

    await finished;
  } finally {
    await app.close();
  }
}

void bootstrap();
```

## RPC contracts

| RPC type | Client call | Result |
| --- | --- | --- |
| Unary | `service.send(request, metadata?, options?)` | Promise resolving to one response; rejects on RPC failure |
| Server streaming | `service.watch(request, metadata?, options?)` | `ClientReadableStream<Response>` |
| Client streaming | `service.upload(callback)` | `ClientWritableStream<Request>`; callback receives the final response or error |
| Bidirectional | `service.chat()` | `ClientDuplexStream<Request, Response>` |

For client-streaming and bidirectional calls, use `write()` to send multiple messages and `end()` to finish the request stream. `end()` closes only the sending side; continue reading or wait for the callback to receive the server's result.

Consume response streams with `data`/`end`/`error` listeners or async iteration. Call `cancel()` when the result is no longer needed. For long-running producers, respect backpressure: when `write()` returns `false`, wait for `drain` before writing more messages.

## Configuration and injection

`GrpcClient.register()` accepts one configuration or an array:

| Configuration field | Meaning |
| --- | --- |
| `url` | Required server address, such as `localhost:50051` |
| `package` | Required proto entry or array of entries, each with `protoPath` and optional `packageName` |
| `clientName` | Optional name identifying a connection; omit for the default client |
| `credentials` | Optional channel credentials, such as `ChannelCredentials.createSsl()`; defaults to an insecure connection |
| `packageDefinitionOptions` | Proto-loader options controlling field names, defaults, enums, longs, and other conversions |
| `options` | Channel options, such as `keepaliveTimeMs` |

`@GrpcService()` identifies an injected service using three fields:

| Injection field | Must match |
| --- | --- |
| `serviceName` | The service name in the proto, such as `Echo` |
| `packageName` | The loaded proto package, such as `example.v1`; omit for a proto without a package |
| `clientName` | The connection's configured name; omit for the default client |

For example, a connection registered with `clientName: 'reporting'` is selected with:

```ts
@GrpcService({
  serviceName: 'Echo',
  packageName: 'example.v1',
  clientName: 'reporting',
})
```

Use distinct client names when registering multiple connections in one call. Keep your TypeScript message types consistent with `packageDefinitionOptions`; loader settings can change the runtime shape of fields.

For provider lookup or test overrides, generate the token rather than hardcoding its format:

```ts
import { grpcClientToken } from '@grpc.ts/nestjs-client';

const token = grpcClientToken({
  serviceName: 'Echo',
  packageName: 'example.v1',
});
```

## Errors and lifecycle

Unary promises reject with gRPC errors containing `code`, `details`, and response metadata. Client-streaming calls report errors through their callback; readable and duplex streams emit `error`. Use the exported `status` constants to distinguish statuses such as `NOT_FOUND`, `UNAVAILABLE`, and `DEADLINE_EXCEEDED`.

Set per-call deadlines when a request must finish within a bounded time. Successful module registration loads proto definitions and creates clients; it does not guarantee the remote server is reachable.

Duplicate client configuration names reject registration. If any client fails to initialize, successfully created clients from that registration are closed and initialization rejects with an `AggregateError`.

Nest closes injected gRPC clients during application shutdown. Call `app.close()` when using a standalone application context, and enable shutdown hooks to close clients on process termination signals. Finish or cancel active streams before shutting down.

## Upgrading

NestJS 10 and 11 are no longer supported. Upgrade your application to NestJS 12 or newer.

Injection tokens now preserve client, package, and service identity without collisions. Replace hardcoded `grpc::...` strings with `@GrpcService()` or `grpcClientToken()`. Existing unary calls continue to return promises; streaming calls use the native contracts above.
