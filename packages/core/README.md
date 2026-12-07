# @grpc.ts/core

Create gRPC clients and servers for unary and streaming RPCs in Node.js using [@grpc/grpc-js](https://github.com/grpc/grpc-node).

## Install

```sh
npm install --save @grpc.ts/core

# or

yarn add @grpc.ts/core

# or

pnpm add @grpc.ts/core
```

## Usage

### Define the proto file

```proto
// example.proto

syntax = "proto3";

import "google/protobuf/timestamp.proto";

package example.v1;

message Message {
  string message = 1;
  google.protobuf.Timestamp created_at = 2;
}

message SendMessageRequest {
  string message = 1;
  google.protobuf.Timestamp created_at = 2;
}

message GetMessageResponse { Message message = 1; }

service ExampleService {
  rpc SendMessage(SendMessageRequest) returns (GetMessageResponse);
}
```

### Client

```ts
import { createClient, createMetadata, dateToGrpcTimestamp } from '@grpc.ts/core';

async function main(): Promise<void> {
  const client = await createClient({
    url: 'localhost:3010',
    package: [
      {
        packageName: 'example.v1',
        protoPath: './example.proto',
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
  });

  try {
    const service = client.getService('ExampleService', {
      packageName: 'example.v1',
    });

    if (!service) {
      throw new Error('ExampleService is missing from example.v1');
    }

    const response = await service.sendMessage(
      { message: 'hello', createdAt: dateToGrpcTimestamp(new Date()) },
      createMetadata({ meta: 'test' }),
    );
    console.log(response);
  } finally {
    client.close();
  }
}

main();
```

### Server

```ts
import { createServer, dateToGrpcTimestamp } from '@grpc.ts/core';

async function main(): Promise<void> {
  const serverObj = await createServer({
    url: 'localhost:3010',
    package: [
      {
        packageName: 'example.v1',
        protoPath: './example.proto',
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
  });

  serverObj.addUnaryHandler(
    'ExampleService',
    'sendMessage',
    (request, metadata) => {
      console.log(request);
      console.log(metadata);
      return {
        message: {
          message: 'hola',
          createdAt: dateToGrpcTimestamp(new Date()),
        },
      };
    },
    { package: 'example.v1' },
  );
}

main();
```

## Unary handler completion

Handlers may return a response, return a promise of a response, or complete the
request through the callback. Returning `undefined` leaves completion to the
callback, which may run asynchronously. A handler that neither returns a response
nor calls the callback leaves the request pending until cancellation or its deadline.

The first completion wins. Subsequent callback calls or returned responses are
ignored. Synchronous throws and rejected promises are sent to the client as gRPC
errors. Pass a status object to the callback to choose a specific gRPC status code.

Registration is scoped to each server. Registering the same RPC again, including
through its upper/lowercase alias, preserves the first handler. Missing services,
missing methods, and attempts to register streaming methods through
`addUnaryHandler` throw `Error` objects.

Client unary methods and their aliases return promises.

## Streaming RPCs

Register each RPC according to the `stream` modifiers in its proto definition.
The streaming handlers receive native grpc-js call objects.

| Proto method | Server registration | Client call |
| --- | --- | --- |
| One request, streamed responses | `addServerStreamingHandler` reads `call.request`, writes responses, then calls `call.end()` | Returns a readable stream |
| Streamed requests, one response | `addClientStreamingHandler` reads the call and invokes the response callback | Takes a callback and returns a writable stream |
| Streams in both directions | `addBidiStreamingHandler` reads and writes on the same call | Returns a duplex stream |

Each registration accepts the service name, RPC name, handler and optional package
selection, just like `addUnaryHandler`. Registration rejects mismatched RPC shapes.
Use the native stream APIs for metadata, deadlines, cancellation and backpressure.

Loader options such as `longs` and `enums` control runtime representations. Callers
must ensure their TypeScript types match those options.


## Tests

From the repository root, run the core suite and its TypeScript checks:

```sh
pnpm exec vitest run packages/core
pnpm exec tsc --noEmit -p packages/core
```

The [test tree](./src/__tests__) mirrors [src](./src). For example,
[handler/unary.spec.ts](./src/__tests__/handler/unary.spec.ts) exercises the
unary factory directly, while [server.e2e.ts](./src/__tests__/server.e2e.ts)
exercises handler registration and completion over real gRPC calls.
The [package entry point tests](./src/__tests__/index.e2e.ts) use built
workspace packages. On a fresh checkout, run `pnpm install` and `pnpm build`
before running the suite.
