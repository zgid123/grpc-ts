import 'reflect-metadata';

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createServer,
  type IGrpcClientProps,
  type IServerWrapperProps,
  type ServiceClient,
} from '@grpc.ts/core';
import { type INestApplicationContext, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { GrpcService } from '../decorators';
import { GrpcClient } from '../GrpcClient';
import { normalizePattern as grpcClientToken } from '../utils';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  send(request: IMessage): Promise<IMessage>;
}

class Consumer {
  public readonly alpha: IEchoClient;
  public readonly beta: IEchoClient;
  public readonly named: IEchoClient;

  constructor(alpha: IEchoClient, beta: IEchoClient, named: IEchoClient) {
    this.alpha = alpha;
    this.beta = beta;
    this.named = named;
  }
}

GrpcService({
  serviceName: 'Echo',
  packageName: 'alpha',
})(Consumer, undefined, 0);
GrpcService({
  serviceName: 'Echo',
  packageName: 'beta',
})(Consumer, undefined, 1);
GrpcService({
  serviceName: 'Echo',
  clientName: 'alpha',
})(Consumer, undefined, 2);

describe('#GrpcClient', () => {
  let directory: string;
  let servers: IServerWrapperProps[];
  let app: INestApplicationContext | undefined;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nest-client-'));

    servers = [];
    const packages = [];

    for (const name of ['alpha', 'beta', '']) {
      const protoPath = join(directory, `${name || 'default'}.proto`);

      await writeFile(
        protoPath,
        `syntax = "proto3";
        ${name ? `package ${name};` : ''}
        message Message { string text = 1; }
        service Echo { rpc Send(Message) returns (Message); }`,
      );

      packages.push({
        packageName: name,
        protoPath,
      });
    }

    const connections = [
      {
        url: `unix:${join(directory, 'default.sock')}`,
        package: packages.slice(0, 2),
      },
      {
        clientName: 'alpha',
        url: `unix:${join(directory, 'named.sock')}`,
        package: packages.slice(2),
      },
    ] satisfies IGrpcClientProps[];

    for (const connection of connections) {
      const server = await createServer(connection);

      servers.push(server);

      for (const entry of connection.package) {
        server.addUnaryHandler(
          'Echo',
          'Send',
          (request) => {
            if (
              !request ||
              typeof request !== 'object' ||
              !('text' in request)
            ) {
              throw new Error('Missing request text');
            }

            return {
              text: `${connection.clientName || 'default'}/${entry.packageName || 'default'}:${request.text}`,
            };
          },
          {
            package: entry.packageName,
          },
        );
      }
    }

    const clientModule = await GrpcClient.register(connections);

    class AppModule {}

    Module({
      imports: [clientModule],
      providers: [Consumer],
    })(AppModule);

    app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
      abortOnError: false,
    });
  });

  afterEach(async () => {
    await app?.close();

    app = undefined;

    for (const { server } of servers) {
      server.forceShutdown();
    }

    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  describe('.register', () => {
    suite('when identical services exist across packages and named clients', () => {
      it('injects the correct clients into constructor parameters', async () => {
        const consumer = app?.get(Consumer);

        if (!consumer) {
          throw new Error('Missing consumer');
        }

        await expect(
          consumer.alpha.send({
            text: 'hello',
          }),
        ).resolves.toEqual({
          text: 'default/alpha:hello',
        });
        await expect(
          consumer.beta.send({
            text: 'hello',
          }),
        ).resolves.toEqual({
          text: 'default/beta:hello',
        });
        await expect(
          consumer.named.send({
            text: 'hello',
          }),
        ).resolves.toEqual({
          text: 'alpha/default:hello',
        });

        expect(
          app?.get(
            grpcClientToken({
              serviceName: 'Echo',
              clientName: 'alpha',
            }),
          ),
        ).toBe(consumer.named);
      });
    });

    suite('when the Nest application shuts down', () => {
      it('closes every injected client channel', async () => {
        const consumer = app?.get(Consumer);

        if (!consumer) {
          throw new Error('Missing consumer');
        }

        const clients = [consumer.alpha, consumer.beta, consumer.named];

        for (const client of clients) {
          await client.send({
            text: 'connected',
          });
        }

        await app?.close();

        app = undefined;

        for (const client of clients) {
          await expect(
            client.send({
              text: 'after close',
            }),
          ).rejects.toThrow('Channel has been shut down');
        }
      });
    });
  });
});
