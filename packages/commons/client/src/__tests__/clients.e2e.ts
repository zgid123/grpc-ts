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
  suite('when named and default clients include an invalid proto', () => {
    it('returns working clients and omits failed clients', async () => {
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
          {
            ...options,
            clientName: 'invalid',
            package: {
              protoPath: join(directory, 'missing.proto'),
            },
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
});
