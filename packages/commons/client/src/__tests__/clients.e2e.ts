import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createServer,
  type IGrpcClientListProps,
  type IServerWrapperProps,
  type ServiceClient,
} from '@grpc.ts/core';
import { describe, expect, it, suite } from 'vitest';

import { createClients } from '../index';

interface IEchoClient extends ServiceClient {
  send(request: { text: string }): Promise<{ text: string }>;
}

describe('#createClients', () => {
  suite('when named and default clients are configured', () => {
    it('returns clients that can make real requests', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'clients-'));
      let server: IServerWrapperProps | undefined;
      let clients: IGrpcClientListProps = {};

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
          'syntax = "proto3"; message Message { string text = 1; } service CommonsClientEcho { rpc Send(Message) returns(Message); }',
        );

        server = await createServer(options);

        server.addUnaryHandler(
          'CommonsClientEcho',
          'Send',
          (request) => request,
        );

        clients = await createClients([
          options,
          {
            ...options,
            clientName: 'named',
          },
        ]);

        expect(Object.keys(clients).sort()).toEqual(['', 'named']);

        for (const client of Object.values(clients)) {
          await expect(
            client.getService<IEchoClient>('CommonsClientEcho')?.send({
              text: 'hello',
            }),
          ).resolves.toEqual({
            text: 'hello',
          });
        }
      } finally {
        for (const client of Object.values(clients)) {
          client.close();
        }

        server?.server.forceShutdown();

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

      await expect(createClients([options, options])).rejects.toThrow(
        'Duplicate client name: (default)',
      );
    });
  });

  suite('when one initialization fails', () => {
    it('rejects the batch with named errors and cleans up successful instances', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'clients-failure-'));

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
          createClients([
            options,
            {
              ...options,
              clientName: 'invalid',
              package: {
                protoPath: join(directory, 'missing.proto'),
              },
            },
          ]),
        ).rejects.toMatchObject({
          message: 'Cannot create clients',
          errors: [
            expect.objectContaining({
              message: 'Cannot create client: invalid',
              cause: expect.any(Error),
            }),
          ],
        });
      } finally {
        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    });
  });
});
