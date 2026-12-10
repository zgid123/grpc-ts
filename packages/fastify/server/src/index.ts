import type { IGrpcServerProps, IServerWrapperProps } from '@grpc.ts/core';
import { createServers } from '@grpc.ts/server-commons';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

import type { TGetServerFunc } from './interface';

export {
  createMetadata,
  createSecureContext,
  createServer,
  dateToGrpcTimestamp,
  GrpcTimestamp,
  grpcTimestampToDate,
  type Server,
  ServerCredentials,
  type ServerDuplexStream,
  type ServerReadableStream,
  type ServerUnaryCall,
  type ServerWritableStream,
  type ServiceError,
  StatusBuilder,
  type StatusObject,
  status,
  type TBidiStreamingHandler,
  type TClientStreamingHandler,
  type Timestamp,
  type TServerStreamingHandler,
  type TUnaryCallback,
  type TUnaryHandlerFunc,
} from '@grpc.ts/core';

const registries = new WeakMap<
  FastifyInstance,
  Map<string, IServerWrapperProps>
>();

const grpcServer: FastifyPluginAsync<
  IGrpcServerProps | IGrpcServerProps[]
> = async (fastify, options) => {
  let servers = registries.get(fastify);

  if (!servers) {
    const registry = new Map<string, IServerWrapperProps>();
    const getServer: TGetServerFunc = (serverName = '') => {
      const server = registry.get(serverName);

      if (!server) {
        throw new Error(`Unknown server name: ${serverName || '(default)'}`);
      }

      return server as ReturnType<TGetServerFunc>;
    };

    fastify.decorate('grpcServer', {
      getServer,
    });
    fastify.addHook('onClose', async () => {
      for (const wrapper of registry.values()) {
        wrapper.server.forceShutdown();
      }

      registry.clear();
    });
    registries.set(fastify, registry);
    servers = registry;
  }

  const configurations = Array.isArray(options) ? options : [options];

  for (const { serverName = '' } of configurations) {
    if (servers.has(serverName)) {
      throw new Error(`Duplicate server name: ${serverName || '(default)'}`);
    }
  }

  const list = await createServers(options);

  for (const [name, server] of Object.entries(list)) {
    servers.set(name, server);
  }
};

export default fp(grpcServer, {
  fastify: '^5.0.0',
  name: '@grpc.ts/fastify-server',
});

declare module 'fastify' {
  export interface FastifyInstance {
    grpcServer: {
      getServer: TGetServerFunc;
    };
  }
}
