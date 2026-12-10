# @grpc.ts/fastify-client

A Fastify plugin for gRPC clients. Requires **Fastify 5.x** (`^5.0.0`);
Fastify 3 and 4 are no longer supported.

## Install

```sh
pnpm add fastify@^5 @grpc.ts/fastify-client
```

## Supported calls

| RPC mode | Client API |
| --- | --- |
| Unary | Promise of the response |
| Client streaming | `ClientWritableStream` with a response callback |
| Server streaming | `ClientReadableStream` |
| Bidirectional streaming | `ClientDuplexStream` |

## Usage

Start the server from the [server README](../server/README.md) and use the same
`echo.proto` file. This example calls all four RPC modes:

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

Use generated service interfaces for your own proto definitions. Streaming calls
retain core's native gRPC stream and callback APIs. The package also exports
`CallOptions` and `status` for call configuration and error handling.

## Lifecycle and named clients

Use `clientName` in configuration and `getService('Echo', { clientName: 'name',
packageName: 'echo.v1' })` to select a named client. Configuration arrays and
repeated registrations with distinct names are supported. Duplicate names in the
same scope reject startup. Unknown clients or services return `undefined`.

Wait for `app.ready()` before accessing the decorator outside a route or plugin.
Each Fastify scope owns its registrations. `await app.close()` closes its gRPC
clients.

See the [Fastify integration guide](../../../docs/src/integration/fastify.md)
for more configuration and lifecycle details.
