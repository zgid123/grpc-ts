import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createServer,
  type IServerWrapperProps,
  type TBidiStreamingHandler,
  type TClientStreamingHandler,
  type TServerStreamingHandler,
  type TUnaryHandlerFunc,
} from '@grpc.ts/core';
import Fastify, { type FastifyInstance } from 'fastify';

import plugin, {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  type ServiceClient,
  type ServiceError,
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

describe('#grpcClient.getService', () => {
  let directory: string;
  let app: FastifyInstance;

  let server: IServerWrapperProps;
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

    server = await createServer(options);

    await app.register(plugin, {
      ...options,
      clientName: 'named',
    });
    await app.ready();

    const echo = app.grpcClient.getService<IEchoClient>('Echo', {
      clientName: 'named',
      packageName: 'echo.v1',
    });

    if (!echo) {
      throw new Error('Echo service is not configured');
    }

    service = echo;
  });

  afterEach(async () => {
    await app.close();

    server?.server.forceShutdown();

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
      const unary: TUnaryHandlerFunc = async (request) => request;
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

      server.addUnaryHandler('Echo', 'Send', unary, packageOptions);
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
});
