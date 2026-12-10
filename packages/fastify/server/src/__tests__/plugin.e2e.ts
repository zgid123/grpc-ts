import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient, createServer, type ServiceClient } from '@grpc.ts/core';
import Fastify, { type FastifyInstance } from 'fastify';

import plugin from '..';

interface IEchoClient extends ServiceClient {
  send(request: { text: string }): Promise<{ text: string }>;
}

describe('#grpcServer', () => {
  let directory: string;
  let protoPath: string;
  const apps: FastifyInstance[] = [];
  const cleanup: (() => void)[] = [];

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'fastify-server-'));
    protoPath = join(directory, 'echo.proto');

    await writeFile(
      protoPath,
      'syntax = "proto3"; message Message { string text = 1; } service Echo { rpc Send(Message) returns(Message); }',
    );
  });

  afterEach(async () => {
    for (const app of apps.splice(0)) {
      await app.close();
    }

    for (const close of cleanup.splice(0)) {
      close();
    }

    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  function createApp() {
    const app = Fastify();
    apps.push(app);
    return app;
  }

  function configuration(name: string) {
    return {
      url: `unix:${join(directory, `${name}.sock`)}`,
      package: {
        protoPath,
      },
    };
  }

  async function connect(app: FastifyInstance, name: string) {
    const options = configuration(name);

    await app.register(plugin, options);

    app.grpcServer.getServer().addUnaryHandler('Echo', 'Send', () => {
      return {
        text: name,
      };
    });

    const client = await createClient(options);

    cleanup.push(() => client.close());
    return client.getService<IEchoClient>('Echo');
  }

  suite('when two independent applications use the same connection name', () => {
    it('isolates lookups and shutdown between independent applications', async () => {
      const first = createApp();
      const second = createApp();
      const firstClient = await connect(first, 'first');
      const firstServer = first.grpcServer.getServer();

      const secondClient = await connect(second, 'second');
      await first.ready();
      await second.ready();

      expect(first.grpcServer.getServer()).toBe(firstServer);
      expect(second.grpcServer.getServer()).not.toBe(firstServer);

      await expect(
        firstClient?.send({
          text: 'request',
        }),
      ).resolves.toEqual({
        text: 'first',
      });
      await expect(
        secondClient?.send({
          text: 'request',
        }),
      ).resolves.toEqual({
        text: 'second',
      });
      await first.close();

      const replacement = await createServer(configuration('first'));

      cleanup.push(() => replacement.server.forceShutdown());
      await expect(
        secondClient?.send({
          text: 'request',
        }),
      ).resolves.toEqual({
        text: 'second',
      });
    });
  });

  suite('when a child plugin registers its own connection', () => {
    it('gives an encapsulated registration its own registry', async () => {
      const app = createApp();
      const parentClient = await connect(app, 'parent');

      const parentServer = app.grpcServer.getServer();
      let childClient: IEchoClient | undefined;

      app.register(async (child) => {
        childClient = await connect(child, 'child');
      });

      await app.ready();

      expect(app.grpcServer.getServer()).toBe(parentServer);

      await expect(
        parentClient?.send({
          text: 'request',
        }),
      ).resolves.toEqual({
        text: 'parent',
      });
      await expect(
        childClient?.send({
          text: 'request',
        }),
      ).resolves.toEqual({
        text: 'child',
      });
    });
  });

  suite('when default and named connections are registered separately', () => {
    it('keeps default and named registrations in the same scope', async () => {
      const app = createApp();

      await app.register(plugin, configuration('default'));
      await app.register(plugin, {
        ...configuration('named'),
        serverName: 'named',
      });
      await app.ready();

      expect(app.grpcServer.getServer()).toBeDefined();
      expect(app.grpcServer.getServer('named')).toBeDefined();
      expect(() => app.grpcServer.getServer('toString')).toThrow(
        'Unknown server name: toString',
      );
    });
  });

  suite('when the plugin receives an array of configurations', () => {
    it('accepts a batch of configurations', async () => {
      const app = createApp();

      await app.register(plugin, [
        configuration('default'),
        {
          ...configuration('named'),
          serverName: 'named',
        },
      ]);
      await app.ready();

      expect(app.grpcServer.getServer()).toBeDefined();
      expect(app.grpcServer.getServer('named')).toBeDefined();
    });
  });

  suite('when a second registration reuses the default name', () => {
    it('rejects duplicate registrations before replacing a resource', async () => {
      const app = createApp();

      app.register(plugin, configuration('first'));
      app.register(plugin, configuration('second'));

      await expect(app.ready()).rejects.toThrow(
        'Duplicate server name: (default)',
      );
    });
  });

  suite('when the configured proto file is missing', () => {
    it('propagates initialization errors', async () => {
      const app = createApp();

      app.register(plugin, {
        ...configuration('invalid'),
        package: {
          protoPath: join(directory, 'missing.proto'),
        },
      });

      await expect(app.ready()).rejects.toThrow('Cannot create servers');
    });
  });
});
