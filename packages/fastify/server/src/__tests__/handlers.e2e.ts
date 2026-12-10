import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createClient,
  type IGrpcClientWrapperProps,
  type ServiceClient,
  type ServiceError,
} from '@grpc.ts/core';
import Fastify, { type FastifyInstance } from 'fastify';

import plugin, {
  status,
  type TBidiStreamingHandler,
  type TClientStreamingHandler,
  type TServerStreamingHandler,
  type TUnaryHandlerFunc,
} from '../index';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  send(request: IMessage): Promise<IMessage>;
  watch(request: IMessage): ClientReadableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
}

describe('#grpcServer.getServer', () => {
  let directory: string;
  let app: FastifyInstance;
  let client: IGrpcClientWrapperProps | undefined;
  let server: ReturnType<typeof app.grpcServer.getServer>;
  let service: IEchoClient;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'handlers-'));

    app = Fastify();

    const protoPath = join(directory, 'echo.proto');

    await writeFile(
      protoPath,
      `syntax = "proto3";
      package echo.v1;
      message Message { string text = 1; }
      service Echo {
        rpc Send(Message) returns(Message);
        rpc Watch(Message) returns(stream Message);
        rpc Upload(stream Message) returns(Message);
        rpc Chat(stream Message) returns(stream Message);
      }`,
    );

    const options = {
      url: `unix:${join(directory, 'rpc.sock')}`,
      package: {
        packageName: 'echo.v1',
        protoPath,
      },
    };

    await app.register(plugin, {
      ...options,
      serverName: 'named',
    });
    await app.ready();

    server = app.grpcServer.getServer('named');

    client = await createClient(options);

    const echo = client.getService<IEchoClient>('Echo', {
      packageName: 'echo.v1',
    });

    if (!echo) {
      throw new Error('Echo service is not configured');
    }

    service = echo;
  });

  afterEach(async () => {
    await app.close();

    client?.close();

    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  suite('when a named proto package exposes all four RPC modes', () => {
    it('supports unary and all three streaming modes with a named package', async () => {
      const packageOptions = {
        package: 'echo.v1',
      };
      const unary: TUnaryHandlerFunc<IMessage, IMessage> = async (request) => {
        return request;
      };
      const watch: TServerStreamingHandler<IMessage, IMessage> = (call) => {
        call.write(call.request);
        call.write(call.request);
        call.end();
      };
      const upload: TClientStreamingHandler<IMessage, IMessage> = (
        call,
        callback,
      ) => {
        const chunks: string[] = [];
        call.on('data', (message: IMessage) => chunks.push(message.text));
        call.on('end', () => {
          callback(null, {
            text: chunks.join(''),
          });
        });
      };
      const chat: TBidiStreamingHandler<IMessage, IMessage> = (call) => {
        call.on('data', (message: IMessage) => call.write(message));
        call.on('end', () => call.end());
      };

      server.addUnaryHandler<IMessage, IMessage>(
        'Echo',
        'Send',
        unary,
        packageOptions,
      );
      server.addServerStreamingHandler<IMessage, IMessage>(
        'Echo',
        'Watch',
        watch,
        packageOptions,
      );
      server.addClientStreamingHandler<IMessage, IMessage>(
        'Echo',
        'Upload',
        upload,
        packageOptions,
      );
      server.addBidiStreamingHandler<IMessage, IMessage>(
        'Echo',
        'Chat',
        chat,
        packageOptions,
      );

      const first = {
        text: 'one',
      };
      const second = {
        text: 'two',
      };

      await expect(service.send(first)).resolves.toEqual(first);

      const messages: IMessage[] = [];

      for await (const message of service.watch(first)) {
        messages.push(message);
      }

      expect(messages).toEqual([first, first]);

      const response = new Promise<IMessage | undefined>((resolve, reject) => {
        const stream = service.upload((error, value) => {
          if (error) {
            reject(error);
          } else {
            resolve(value);
          }
        });
        stream.write(first);
        stream.end(second);
      });

      await expect(response).resolves.toEqual({
        text: 'onetwo',
      });

      const stream = service.chat();
      const replies = stream[Symbol.asyncIterator]();
      stream.write(first);

      await expect(replies.next()).resolves.toMatchObject({
        value: first,
        done: false,
      });

      stream.end(second);

      await expect(replies.next()).resolves.toMatchObject({
        value: second,
        done: false,
      });
      await expect(replies.next()).resolves.toMatchObject({
        done: true,
      });
    });
  });

  suite('when handlers throw a gRPC status error', () => {
    it('propagates errors from every handler mode', async () => {
      const fail = async () => {
        throw Object.assign(new Error('invalid message'), {
          code: status.INVALID_ARGUMENT,
        });
      };
      const packageOptions = {
        package: 'echo.v1',
      };
      server.addUnaryHandler('Echo', 'Send', fail, packageOptions);
      server.addServerStreamingHandler('Echo', 'Watch', fail, packageOptions);
      server.addClientStreamingHandler('Echo', 'Upload', fail, packageOptions);
      server.addBidiStreamingHandler('Echo', 'Chat', fail, packageOptions);

      const request = {
        text: 'invalid',
      };
      const expected = {
        code: status.INVALID_ARGUMENT,
        details: 'invalid message',
      };

      await expect(service.send(request)).rejects.toMatchObject(expected);
      await expect(
        service.watch(request)[Symbol.asyncIterator]().next(),
      ).rejects.toMatchObject(expected);

      const uploadError = new Promise<ServiceError | null>((resolve) => {
        service.upload(resolve).end(request);
      });

      await expect(uploadError).resolves.toMatchObject(expected);

      const chat = service.chat();
      chat.end(request);

      await expect(chat[Symbol.asyncIterator]().next()).rejects.toMatchObject(
        expected,
      );
    });
  });
});
