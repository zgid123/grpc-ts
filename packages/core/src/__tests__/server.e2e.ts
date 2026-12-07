import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createClient,
  createMetadata,
  createServer,
  type IGrpcClientWrapperProps,
  type IServerWrapperProps,
  type ServiceClient,
  type ServiceError,
  status,
} from '../index';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  watch(request: IMessage): ClientReadableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, value?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
  send(
    request: IMessage,
    metadata?: ReturnType<typeof createMetadata>,
  ): Promise<IMessage>;
  callback(request: IMessage): Promise<IMessage>;
  fail(request: IMessage): Promise<IMessage>;
}

describe('#createServer', () => {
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
        rpc Upload(stream Message) returns(Message);
        rpc Chat(stream Message) returns(stream Message);
        rpc Watch(Message) returns(stream Message);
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

  suite('when RPCs stream requests or responses', () => {
    it('supports server, client, and duplex streams over the transport', async () => {
      const options = {
        url: `unix:${join(directory, 'streams.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      };

      server = await createServer(options);
      server.addServerStreamingHandler<IMessage, IMessage>(
        'SourceEcho',
        'Watch',
        (call) => {
          call.write(call.request);
          call.write(call.request);
          call.end();
        },
      );
      server.addClientStreamingHandler<IMessage, IMessage>(
        'SourceEcho',
        'Upload',
        (call, callback) => {
          const chunks: string[] = [];
          call.on('data', (message: IMessage) => chunks.push(message.text));
          call.on('end', () =>
            callback(null, {
              text: chunks.join(''),
            }),
          );
        },
      );
      server.addBidiStreamingHandler<IMessage, IMessage>(
        'SourceEcho',
        'Chat',
        (call) => {
          call.on('data', (message: IMessage) => call.write(message));
          call.on('end', () => call.end());
        },
      );

      client = await createClient(options);
      const service = client.getService<IEchoClient>('SourceEcho');
      if (!service) {
        throw new Error('Missing echo service');
      }

      const first = {
        text: 'one',
      };
      const second = {
        text: 'two',
      };
      const received = [];
      for await (const message of service.watch(first)) {
        received.push(message);
      }
      expect(received).toEqual([first, first]);

      const response = await new Promise<IMessage | undefined>(
        (resolve, reject) => {
          const stream = service.upload((error, message) => {
            if (error) {
              reject(error);
            } else {
              resolve(message);
            }
          });
          stream.write(first);
          stream.end(second);
        },
      );
      expect(response?.text).toBe('onetwo');

      const chat = service.chat();
      const replies = chat[Symbol.asyncIterator]();
      chat.write(first);
      expect((await replies.next()).value).toEqual(first);
      chat.end(second);
      expect((await replies.next()).value).toEqual(second);
      expect((await replies.next()).done).toBe(true);
    });
  });

  suite('when streaming handlers fail', () => {
    it('delivers handler errors to readers and the upload callback', async () => {
      const options = {
        url: `unix:${join(directory, 'errors.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      };

      server = await createServer(options);

      const fail = async () => {
        throw Object.assign(new Error('stream failed'), {
          code: status.INVALID_ARGUMENT,
        });
      };
      server.addServerStreamingHandler('SourceEcho', 'Watch', fail);
      server.addBidiStreamingHandler('SourceEcho', 'Chat', fail);
      server.addClientStreamingHandler('SourceEcho', 'Upload', fail);

      client = await createClient(options);

      const service = client.getService<IEchoClient>('SourceEcho');
      if (!service) {
        throw new Error('Missing echo service');
      }

      const expected = {
        code: status.INVALID_ARGUMENT,
        details: 'stream failed',
      };
      const watch = service.watch({
        text: '',
      });

      await expect(watch[Symbol.asyncIterator]().next()).rejects.toMatchObject(
        expected,
      );

      const chat = service.chat();
      chat.end();

      await expect(chat[Symbol.asyncIterator]().next()).rejects.toMatchObject(
        expected,
      );

      const error = await new Promise((resolve) =>
        service.upload(resolve).end(),
      );

      expect(error).toMatchObject(expected);
    });
  });

  suite('when a streaming handler fails after sending its final response', () => {
    it('preserves the completed response for all three streaming modes', async () => {
      const options = {
        url: `unix:${join(directory, 'completed.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      };
      const response = {
        text: 'completed',
      };

      server = await createServer(options);

      server.addClientStreamingHandler(
        'SourceEcho',
        'Upload',
        (_call, callback) => {
          callback(null, response);
          throw new Error('after callback');
        },
      );
      server.addServerStreamingHandler('SourceEcho', 'Watch', (call) => {
        call.write(response);
        call.end();
        throw new Error('after end');
      });
      server.addBidiStreamingHandler('SourceEcho', 'Chat', (call) => {
        call.write(response);
        call.end();
        throw new Error('after end');
      });

      client = await createClient(options);

      const service = client.getService<IEchoClient>('SourceEcho');

      if (!service) {
        throw new Error('Missing echo service');
      }

      const upload = new Promise<IMessage | undefined>((resolve, reject) => {
        service
          .upload((error, value) => {
            if (error) {
              reject(error);
            } else {
              resolve(value);
            }
          })
          .end();
      });

      await expect(upload).resolves.toEqual(response);

      const chat = service.chat();
      chat.end();

      for (const stream of [service.watch(response), chat]) {
        const messages = [];

        for await (const message of stream) {
          messages.push(message);
        }

        expect(messages).toEqual([response]);
      }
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
      expect(() =>
        server?.addUnaryHandler('SourceEcho', 'Missing', () => undefined),
      ).toThrow('SourceEcho service does not have Missing rpc method');
      expect(() =>
        server?.addUnaryHandler('SourceEcho', '', () => undefined),
      ).toThrow('SourceEcho service does not have  rpc method');
      expect(() =>
        server?.addUnaryHandler('SourceEcho', 'Watch', () => undefined),
      ).toThrow('SourceEcho.Watch is not a unary RPC');
    });
  });
  suite('when separate servers register the same RPC', () => {
    it('keeps registrations independent and treats method aliases as duplicates', async () => {
      for (const text of ['first', 'second']) {
        const options = {
          url: `unix:${join(directory, `${text}.sock`)}`,
          package: {
            protoPath: join(directory, 'echo.proto'),
          },
        };

        server = await createServer(options);

        server.addUnaryHandler('SourceEcho', 'Send', () => {
          return {
            text,
          };
        });
        server.addUnaryHandler('SourceEcho', 'send', () => {
          return {
            text: 'duplicate',
          };
        });

        client = await createClient(options);

        await expect(
          client.getService<IEchoClient>('SourceEcho')?.send({
            text: '',
          }),
        ).resolves.toEqual({
          text,
        });

        client.close();
        server.server.forceShutdown();
      }
    });
  });

  suite('when handlers complete asynchronously or fail', () => {
    it('waits for callbacks and propagates sync and async errors', async () => {
      const options = {
        url: `unix:${join(directory, 'completion.sock')}`,
        package: {
          protoPath: join(directory, 'echo.proto'),
        },
      };

      server = await createServer(options);

      server.addUnaryHandler('SourceEcho', 'Send', async () => {
        throw new Error('async failure');
      });
      server.addUnaryHandler('SourceEcho', 'Fail', () => {
        throw new Error('sync failure');
      });
      server.addUnaryHandler(
        'SourceEcho',
        'Callback',
        (_request, _metadata, _call, callback) => {
          setImmediate(() => {
            callback(null, {
              text: 'first completion',
            });
            callback(new Error('ignored completion'));
          });
        },
      );

      client = await createClient(options);

      const service = client.getService<IEchoClient>('SourceEcho');

      await expect(
        service?.send({
          text: '',
        }),
      ).rejects.toMatchObject({
        code: status.UNKNOWN,
        details: 'async failure',
      });
      await expect(
        service?.fail({
          text: '',
        }),
      ).rejects.toMatchObject({
        code: status.UNKNOWN,
        details: 'sync failure',
      });
      await expect(
        service?.callback({
          text: '',
        }),
      ).resolves.toEqual({
        text: 'first completion',
      });
    });
  });
});
