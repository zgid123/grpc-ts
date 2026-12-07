import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createClient,
  createServer,
  type IGrpcClientWrapperProps,
  type IGrpcServerListProps,
  type ServiceClient,
} from '@grpc.ts/core';
import { describe, expect, it, suite } from 'vitest';

import { createServers } from '../index';

interface IEchoClient extends ServiceClient {
  send(request: { text: string }): Promise<{ text: string }>;
}

describe('#createServers', () => {
  suite('when a named server is configured', () => {
    it('returns a server that handles real requests', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'servers-'));
      let servers: IGrpcServerListProps = {};
      let client: IGrpcClientWrapperProps | undefined;

      try {
        const protoPath = join(directory, 'echo.proto');
        const options = {
          url: `unix:${join(directory, 'rpc.sock')}`,
          package: {
            protoPath,
          },
        };

        await writeFile(
          protoPath,
          'syntax = "proto3"; message Message { string text = 1; } service CommonsServerEcho { rpc Send(Message) returns(Message); }',
        );

        servers = await createServers([
          {
            ...options,
            serverName: 'named',
          },
        ]);

        expect(Object.keys(servers)).toEqual(['named']);

        servers.named?.addUnaryHandler(
          'CommonsServerEcho',
          'Send',
          (request) => request,
        );

        client = await createClient(options);

        await expect(
          client.getService<IEchoClient>('CommonsServerEcho')?.send({
            text: 'hello',
          }),
        ).resolves.toEqual({
          text: 'hello',
        });
      } finally {
        client?.close();

        for (const server of Object.values(servers)) {
          server.server.forceShutdown();
        }

        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    });
  });
  suite('when names are duplicated', () => {
    it('rejects before loading any proto files', async () => {
      const options = {
        url: 'localhost:0',
        package: {
          protoPath: 'does-not-exist.proto',
        },
      };

      await expect(createServers([options, options])).rejects.toThrow(
        'Duplicate server name: (default)',
      );
    });
  });

  suite('when one initialization fails', () => {
    it('rejects the batch with named errors and cleans up successful instances', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'servers-failure-'));

      try {
        const protoPath = join(directory, 'echo.proto');
        const options = {
          url: `unix:${join(directory, 'rpc.sock')}`,
          package: {
            protoPath,
          },
        };

        await writeFile(
          protoPath,
          'syntax = "proto3"; message Message { string text = 1; } service Echo { rpc Send(Message) returns(Message); }',
        );

        await expect(
          createServers([
            options,
            {
              ...options,
              serverName: 'invalid',
              package: {
                protoPath: join(directory, 'missing.proto'),
              },
            },
          ]),
        ).rejects.toMatchObject({
          message: 'Cannot create servers',
          errors: [
            expect.objectContaining({
              message: 'Cannot create server: invalid',
              cause: expect.any(Error),
            }),
          ],
        });

        const replacement = await createServer(options);

        replacement.server.forceShutdown();
      } finally {
        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    });
  });
});
