import { createClients } from '@grpc.ts/client-commons';
import type { IGrpcClientProps, IGrpcClientWrapperProps } from '@grpc.ts/core';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

import type { TGetServiceFunc } from './interface';

export {
  type CallOptions,
  ChannelCredentials,
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createClient,
  createMetadata,
  createSecureContext,
  dateToGrpcTimestamp,
  GrpcTimestamp,
  grpcTimestampToDate,
  type ServiceClient,
  type ServiceError,
  status,
} from '@grpc.ts/core';

const registries = new WeakMap<
  FastifyInstance,
  Map<string, IGrpcClientWrapperProps>
>();

const grpcClient: FastifyPluginAsync<
  IGrpcClientProps | IGrpcClientProps[]
> = async (fastify, options) => {
  let clients = registries.get(fastify);

  if (!clients) {
    const registry = new Map<string, IGrpcClientWrapperProps>();
    const getService: TGetServiceFunc = (serviceName, options = {}) => {
      const { clientName = '', packageName = '' } = options;

      return registry.get(clientName)?.getService(serviceName, {
        packageName,
      });
    };

    fastify.decorate('grpcClient', {
      getService,
    });
    fastify.addHook('onClose', async () => {
      for (const client of registry.values()) {
        client.close();
      }

      registry.clear();
    });
    registries.set(fastify, registry);
    clients = registry;
  }

  const configurations = Array.isArray(options) ? options : [options];

  for (const { clientName = '' } of configurations) {
    if (clients.has(clientName)) {
      throw new Error(`Duplicate client name: ${clientName || '(default)'}`);
    }
  }

  const list = await createClients(options);

  for (const [name, client] of Object.entries(list)) {
    clients.set(name, client);
  }
};

export default fp(grpcClient, {
  fastify: '^5.0.0',
  name: '@grpc.ts/fastify-client',
});

declare module 'fastify' {
  export interface FastifyInstance {
    grpcClient: {
      getService: TGetServiceFunc;
    };
  }
}
