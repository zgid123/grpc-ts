import { once } from 'node:events';
import { createServer } from 'node:http2';
import { createHonoGrpcClient } from '@grpc.ts/hono-client';
import { getRequestListener } from '@hono/node-server';
import { type Context, Hono } from 'hono';

import {
  bidiStreamingHandler,
  Code,
  ConnectError,
  clientStreamingHandler,
  type IGrpcServerEnv,
  serverStreamingHandler,
  unaryHandler,
} from '../../index';
import { echoMethod, protoPath } from './echoMethod';
import {
  ECHO,
  type IEcho,
  PACKAGE_NAME,
} from './protobufTypings/echo.interface';

interface IRequestEnv {
  // biome-ignore lint/style/useNamingConvention: Hono defines this environment key.
  Variables: {
    requestId: string;
  };
}

export async function startEchoServer() {
  const paths: string[] = [];
  const completed: string[] = [];
  const cancellation = Promise.withResolvers<void>();
  const app = new Hono<IGrpcServerEnv & IRequestEnv>();
  const echoRoutes = new Hono<IRequestEnv>()
    .post(
      '/Watch',
      serverStreamingHandler(
        echoMethod('watch', 'server_streaming'),
        async (message, send) => {
          await send(message);

          if (message.text === 'fail') {
            throw new ConnectError('Watch failed', Code.Aborted);
          }

          await send(message);
        },
      ),
    )
    .post(
      '/Send',
      unaryHandler(
        echoMethod('send', 'unary'),
        (message, c: Context<IRequestEnv>) => {
          if (!message.text) {
            throw new ConnectError('Missing text', Code.InvalidArgument);
          }

          return {
            text: c.var.requestId || message.text,
          };
        },
      ),
    )
    .post(
      '/Upload',
      clientStreamingHandler(
        echoMethod('upload', 'client_streaming'),
        async (messages) => {
          let text = '';

          for await (const message of messages) {
            text += message.text;
          }

          return {
            text,
          };
        },
      ),
    )
    .post(
      '/Chat',
      bidiStreamingHandler(
        echoMethod('chat', 'bidi_streaming'),
        async (messages, send, _context, rpc) => {
          rpc.signal.addEventListener('abort', () => cancellation.resolve(), {
            once: true,
          });

          for await (const message of messages) {
            await send(message);
          }
        },
      ),
    );

  app.use('/echo.v1.Echo/*', async (context, next) => {
    if (context.req.header('x-access') === 'denied') {
      return context.text('Forbidden', 403);
    }

    context.set('requestId', context.req.header('x-request-id') ?? '');
    paths.push(context.req.path);

    await next();

    completed.push(context.req.path);
  });
  app.route('/echo.v1.Echo', echoRoutes);
  app.get('/health', (context) => context.text('healthy'));

  const http = createServer(getRequestListener(app.fetch));
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');

  const address = http.address();

  if (!address || typeof address === 'string') {
    throw new Error('Expected an HTTP/2 port');
  }

  const url = `127.0.0.1:${address.port}`;
  const config = {
    url,
    package: {
      packageName: PACKAGE_NAME,
      protoPath,
    },
  };

  async function closeListener(): Promise<void> {
    await new Promise<void>((resolve) => http.close(() => resolve()));
  }

  try {
    const client = await createHonoGrpcClient(config);
    const service = client.getService<IEcho>(ECHO, {
      packageName: PACKAGE_NAME,
    });

    if (!service) {
      client.close();
      throw new Error('Missing Echo client');
    }

    return {
      service,
      url,
      paths,
      completed,
      cancelled: cancellation.promise,
      async close() {
        client.close();
        await closeListener();
      },
    };
  } catch (error) {
    await closeListener();
    throw error;
  }
}
