# @grpc.ts/hono-client

Call gRPC services from Hono 5 routes on Node.js. Create the adapter once at startup to share channels across requests.

```sh
pnpm add hono@^5 @grpc.ts/hono-client
```

## Supported calls

| RPC mode                | Echo method | Client result                                          |
| ----------------------- | ----------- | ------------------------------------------------------ |
| Unary                   | `send`      | Promise of one reply                                   |
| Server streaming        | `watch`     | Readable stream of replies                             |
| Client streaming        | `upload`    | Writable request stream with a final response callback |
| Bidirectional streaming | `chat`      | Duplex stream for sending and receiving independently  |

## Call the Echo service

This route calls all four methods of the Echo service defined in the [server example](https://github.com/zgid123/grpc-ts/tree/main/packages/hono/server).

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
```

## Lifecycle and named clients

To use several upstreams, pass an array of configurations with distinct `clientName` values and select one with the `clientName` lookup option. An omitted name selects the default client. Call `client.close()` during application shutdown.

For split REST modules, give the child app an environment that includes `IGrpcClientEnv`. Install the shared client middleware on the parent before mounting the child. Each child route can use `c.var.grpcClient` alongside variables populated by your authentication middleware.

```ts
type TUsersEnv = IAuthenticatedContextVariables & IGrpcClientEnv;

const usersEndpoint = new Hono<TUsersEnv>().get('/:userId', async (c) => {
  const users = c.var.grpcClient.getService<IUsersClient>('Users', {
    packageName: 'internal.v1',
  });

  if (!users) {
    throw new Error('Users service is missing');
  }

  const user = await users.getUser({
    userId: c.req.param('userId'),
  });

  return c.json(user);
});

const internalEndpoints = new Hono<TUsersEnv>()
  .use('*', requireAdminMiddleware)
  .use('*', client.middleware)
  .route('/users', usersEndpoint);
```
