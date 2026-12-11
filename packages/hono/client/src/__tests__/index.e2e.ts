import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type ServiceClient } from '@grpc.ts/core';
import { Hono } from 'hono';

import { createHonoGrpcClient, type IGrpcClientEnv } from '../index';

interface IEchoClient extends ServiceClient {
  send(request: { text: string }): Promise<{ text: string }>;
}

describe('#createHonoGrpcClient', () => {
  suite('when middleware selects a named upstream', () => {
    it('forwards a route request to the selected gRPC service', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'hono-client-'));
      const config = {
        url: `unix:${join(directory, 'upstream.sock')}`,
        package: {
          protoPath: fileURLToPath(
            new URL('./fixtures/echo.proto', import.meta.url),
          ),
          packageName: 'echo.v1',
        },
      };
      let upstream: Awaited<ReturnType<typeof createServer>> | undefined;
      let client: Awaited<ReturnType<typeof createHonoGrpcClient>> | undefined;

      try {
        upstream = await createServer(config);
        upstream.addUnaryHandler('Echo', 'Send', (message) => message, {
          package: 'echo.v1',
        });

        client = await createHonoGrpcClient([
          {
            ...config,
            url: `unix:${join(directory, 'unused.sock')}`,
          },
          {
            ...config,
            clientName: 'upstream',
          },
        ]);

        const app = new Hono<IGrpcClientEnv>()
          .use(client.middleware)
          .get('/forward/:text', async (c) => {
            const echo = c.var.grpcClient.getService<IEchoClient>('Echo', {
              clientName: 'upstream',
              packageName: 'echo.v1',
            });

            if (!echo) {
              throw new Error('Missing named Echo client');
            }

            const reply = await echo.send({
              text: c.req.param('text'),
            });

            return c.text(reply.text);
          });
        const response = await app.request('/forward/forwarded');

        expect(response.status).toBe(200);
        await expect(response.text()).resolves.toBe('forwarded');
      } finally {
        client?.close();
        upstream?.server.forceShutdown();
        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    });
  });
});
