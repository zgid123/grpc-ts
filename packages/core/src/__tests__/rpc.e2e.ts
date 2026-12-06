import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import {
  createClient,
  createMetadata,
  createServer,
  type IGrpcClientWrapperProps,
  type IServerWrapperProps,
  type ServiceClient,
  status,
} from '../index';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  send(
    request: IMessage,
    metadata?: ReturnType<typeof createMetadata>,
  ): Promise<IMessage>;
  callback(request: IMessage): Promise<IMessage>;
  fail(request: IMessage): Promise<IMessage>;
}

describe('core unary RPC', () => {
  let directory: string;
  let server: IServerWrapperProps | undefined;
  let client: IGrpcClientWrapperProps | undefined;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'rpc-'));

    await writeFile(
      join(directory, 'echo.proto'),
      `syntax = "proto3";
      message Message { string text = 1; }
      service SourceEcho {
        rpc Send(Message) returns(Message);
        rpc Callback(Message) returns(Message);
        rpc Fail(Message) returns(Message);
      }`,
    );
  });

  afterEach(async () => {
    client?.close();
    server?.server.forceShutdown();

    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  suite('when handlers return values or invoke callbacks', () => {
    it('preserves metadata, callback precedence, errors, and duplicate registration', async () => {
      const options = {
        url: `unix:${join(directory, 'rpc.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      };

      server = await createServer(options);

      server.addUnaryHandler('SourceEcho', 'Send', (request, metadata) => {
        return {
          text: `${(request as IMessage).text}:${metadata.get('trace')[0]}`,
        };
      });
      server.addUnaryHandler('SourceEcho', 'Send', () => {
        return {
          text: 'must not replace the first handler',
        };
      });
      server.addUnaryHandler(
        'SourceEcho',
        'Callback',
        (_request, _metadata, _call, callback) => {
          callback(null, {
            text: 'callback',
          });

          return {
            text: 'ignored',
          };
        },
      );
      server.addUnaryHandler(
        'SourceEcho',
        'Fail',
        (_request, _metadata, _call, callback) => {
          callback({
            code: status.INVALID_ARGUMENT,
            details: 'bad message',
          });
        },
      );

      client = await createClient(options);

      const service = client.getService<IEchoClient>('SourceEcho');
      const metadata = createMetadata({
        trace: 'test',
      });

      await expect(
        service?.send(
          {
            text: 'hello',
          },
          metadata,
        ),
      ).resolves.toEqual({
        text: 'hello:test',
      });
      await expect(
        service?.callback({
          text: '',
        }),
      ).resolves.toEqual({
        text: 'callback',
      });
      await expect(
        service?.fail({
          text: '',
        }),
      ).rejects.toMatchObject({
        code: status.INVALID_ARGUMENT,
        details: 'bad message',
      });

      expect(client.getPackages()['']?.SourceEcho).toBe(service);
      expect(client.getService('Missing')).toBeUndefined();
      expect(
        client.getService('SourceEcho', {
          packageName: 'missing',
        }),
      ).toBeUndefined();
    });
  });

  suite('when a requested service or RPC does not exist', () => {
    it('retains the registration errors', async () => {
      server = await createServer({
        url: `unix:${join(directory, 'rpc.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      });

      expect(() =>
        server?.addUnaryHandler('Missing', 'Send', () => undefined),
      ).toThrow('Cannot find service Missing');
      expect(() =>
        server?.addUnaryHandler('SourceEcho', 'Missing', () => undefined),
      ).toThrow('SourceEcho service does not have Missing rpc method');
    });
  });
});
