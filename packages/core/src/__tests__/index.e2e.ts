import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it, suite } from 'vitest';

const execFileAsync = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const packages = [
  ['core', 'core'],
  ['cli', 'cli'],
  ['client-commons', 'commons/client'],
  ['server-commons', 'commons/server'],
  ['fastify-client', 'fastify/client'],
  ['fastify-server', 'fastify/server'],
  ['nestjs-client', 'nestjs/client'],
  ['nestjs-server', 'nestjs/server'],
] as const;

describe('built package distributions', () => {
  for (const format of ['esm', 'cjs']) {
    suite(`when consumed through ${format} package exports`, () => {
      it('loads all packages and preserves core, Fastify, and NestJS RPC behavior', async () => {
        const project = await mkdtemp(join(tmpdir(), 'grpc-distribution-'));

        try {
          await mkdir(join(project, 'node_modules/@grpc.ts'), {
            recursive: true,
          });

          await symlink(
            join(root, 'examples/fastify/node_modules/fastify'),
            join(project, 'node_modules/fastify'),
            'junction',
          );

          for (const [name, directory] of packages) {
            await symlink(
              join(root, 'packages', directory),
              join(project, 'node_modules/@grpc.ts', name),
              'junction',
            );
          }

          await symlink(
            join(root, 'examples/nestjs/node_modules/@types'),
            join(project, 'node_modules/@types'),
            'junction',
          );
          await writeFile(
            join(project, `consumer.${format === 'esm' ? 'mts' : 'cts'}`),
            `import Fastify from 'fastify';
            import client from '@grpc.ts/fastify-client';
            import server from '@grpc.ts/fastify-server';
            import { createClient, type IClientProps } from '@grpc.ts/core';
            import { GrpcClient } from '@grpc.ts/nestjs-client';
            import { GrpcServer } from '@grpc.ts/nestjs-server';
            import type { IConfigProps } from '@grpc.ts/cli';
            const options = {
              url: 'localhost:5000', package: { protoPath: 'echo.proto' },
            } satisfies IClientProps;
            const app = Fastify();
            app.register(client, options);
            app.register(server, options);
            app.grpcClient.getService('Echo');
            // @ts-expect-error Service names must remain strings, not any.
            app.grpcClient.getService(123);
            app.grpcServer.getServer().addUnaryHandler<{ text: string }>('Echo', 'Send', (request) => ({ text: request.text }));
            createClient(options);
            GrpcClient.register(options);
            GrpcServer.createService(options);
            export const config: IConfigProps = { monorepo: {
              packageName: 'generated', workspacePath: '.',
              compiler: { engine: 'tsup', options: { dts: true } },
            } };`,
          );
          await execFileAsync(
            process.execPath,
            [
              join(root, 'node_modules/typescript/bin/tsc'),
              '--noEmit',
              '--strict',
              '--skipLibCheck',
              '--module',
              'NodeNext',
              '--target',
              'ES2022',
              `consumer.${format === 'esm' ? 'mts' : 'cts'}`,
            ],
            {
              cwd: project,
              timeout: 30_000,
            },
          ).catch((error: unknown) => {
            if (error && typeof error === 'object' && 'stdout' in error) {
              throw new Error(String(error.stdout), {
                cause: error,
              });
            }

            throw error;
          });
          await writeFile(
            join(project, 'echo.proto'),
            `syntax = "proto3";
            package regression;
            message Message { string text = 1; }
            service Echo {
              rpc Return (Message) returns (Message);
              rpc Callback (Message) returns (Message);
              rpc Fail (Message) returns (Message);
            }
            service FastifyEcho { rpc Send (Message) returns (Message); }
            service NestEcho { rpc Send (Message) returns (Message); }`,
          );
          await writeFile(
            join(project, 'check.mjs'),
            `import assert from 'node:assert/strict';
            import { createRequire } from 'node:module';
            import { createServer as createTcpServer } from 'node:net';
            const require = createRequire(import.meta.url);
            const load = ${format === 'esm' ? '(name) => import(name)' : '(name) => require(name)'};
            for (const name of ${JSON.stringify(packages.map(([name]) => `@grpc.ts/${name}`))}) {
              await load(name);
            }
            const grpc = await load('@grpc.ts/core');
            const date = new Date('2026-01-01T00:00:00.123Z');
            assert.equal(grpc.grpcTimestampToDate(grpc.dateToGrpcTimestamp(date)).getTime(), date.getTime());
            const tcp = createTcpServer();
            await new Promise((resolve) => tcp.listen(0, '127.0.0.1', resolve));
            const url = '127.0.0.1:' + tcp.address().port;
            await new Promise((resolve, reject) => tcp.close((error) => error ? reject(error) : resolve()));
            const options = {
              url,
              package: { protoPath: './echo.proto', packageName: 'regression' },
            };
            const wrapper = await grpc.createServer(options);
            let client;
            try {
              wrapper.addUnaryHandler('Echo', 'Return', async (request, metadata) => {
                assert.deepEqual(metadata.get('trace'), ['regression']);
                return { text: request.text + ':return' };
              }, { package: 'regression' });
              wrapper.addUnaryHandler('Echo', 'Callback', (request, _metadata, _call, callback) => {
                callback(null, { text: request.text + ':callback' });
                return { text: 'ignored' };
              }, { package: 'regression' });
              wrapper.addUnaryHandler('Echo', 'Fail', (_request, _metadata, _call, callback) => {
                callback({ code: grpc.status.INVALID_ARGUMENT, details: 'invalid request' });
              }, { package: 'regression' });
              client = await grpc.createClient(options);
              const service = client.getService('Echo', { packageName: 'regression' });
              assert.deepEqual(await service.Return({ text: 'hello' }, grpc.createMetadata({ trace: 'regression' })), { text: 'hello:return' });
              assert.deepEqual(await service.callback({ text: 'hello' }), { text: 'hello:callback' });
              await assert.rejects(service.fail({}), { code: grpc.status.INVALID_ARGUMENT, details: 'invalid request' });
              assert.equal(client.getService('Missing'), undefined);
              assert.equal(client.getPackages().regression.Echo, service);
            } finally {
              client?.close();
              wrapper.server.forceShutdown();
            }
            async function nextUrl() {
              const socket = createTcpServer();
              await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
              const address = '127.0.0.1:' + socket.address().port;
              await new Promise((resolve, reject) => socket.close((error) => error ? reject(error) : resolve()));
              return address;
            }
            const fastify = require('fastify')();
            const fastifyServer = await load('@grpc.ts/fastify-server');
            const fastifyClient = await load('@grpc.ts/fastify-client');
            const fastifyOptions = { ...options, url: await nextUrl() };
            try {
              await fastify.register(fastifyServer.default, fastifyOptions);
              fastify.grpcServer.getServer().addUnaryHandler('FastifyEcho', 'Send', (request) => ({ text: request.text + ':fastify' }), { package: 'regression' });
              await fastify.register(fastifyClient.default, fastifyOptions);
              const service = fastify.grpcClient.getService('FastifyEcho', { packageName: 'regression' });
              assert.deepEqual(await service.send({ text: 'hello' }), { text: 'hello:fastify' });
              assert.equal(fastify.grpcServer.getServer('missing'), undefined);
              assert.throws(() => fastify.grpcClient.getService('Echo', { clientName: 'missing' }), TypeError);
            } finally {
              await fastify.close();
            }
            const { GrpcServer } = await load('@grpc.ts/nestjs-server');
            const { GrpcClient, grpcClientToken } = await load('@grpc.ts/nestjs-client');
            const nestOptions = { ...options, url: await nextUrl() };
            const strategy = new GrpcServer(nestOptions);
            let module;
            try {
              strategy.addHandler({
                isGrpc: true, type: 'unary', serviceName: 'NestEcho', rpcName: 'Send', options: { package: 'regression' },
              }, async (request) => ({ text: request.text + ':nest' }));
              await strategy.listen(() => {});
              module = await GrpcClient.register(nestOptions);
              const token = grpcClientToken({
                packageName: 'regression',
                serviceName: 'NestEcho',
              });
              const provider = module.providers.find((provider) => provider.provide === token);
              assert.deepEqual(await provider.useValue.send({ text: 'hello' }), { text: 'hello:nest' });
              assert.deepEqual(module.exports, module.providers);
            } finally {
              for (const provider of module?.providers ?? []) provider.useValue.onApplicationShutdown();
              await strategy.close();
            }
            console.log('distribution checks passed');`,
          );

          const { stdout } = await execFileAsync(
            process.execPath,
            ['check.mjs'],
            {
              cwd: project,
              timeout: 15_000,
            },
          );

          expect(stdout).toContain('distribution checks passed');
        } finally {
          await rm(project, {
            recursive: true,
            force: true,
          });
        }
      }, 45_000);
    });
  }
});
