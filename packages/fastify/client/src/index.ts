import { createClients } from '@grpc.ts/client-commons';
import type { IGrpcClientListProps, IGrpcClientProps } from '@grpc.ts/core';
import type { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

import type { TGetServiceFunc } from './interface';

export {
  ChannelCredentials,
  createClient,
  createMetadata,
  createSecureContext,
  dateToGrpcTimestamp,
  GrpcTimestamp,
  grpcTimestampToDate,
} from '@grpc.ts/core';

let grpcClientList: IGrpcClientListProps = {};

const getService: TGetServiceFunc = (serviceName, options = {}) => {
  const { clientName = '', packageName = '' } = options;
  const client = grpcClientList[clientName] as NonNullable<
    IGrpcClientListProps[string]
  >;

  return client.getService(serviceName, {
    packageName,
  });
};

const grpcClient: FastifyPluginAsync<
  IGrpcClientProps | IGrpcClientProps[]
> = async (fastify, options) => {
  if (!fastify.hasDecorator('grpcClient')) {
    fastify.decorate('grpcClient', {
      getService,
    });
  }

  const list = await createClients(options);

  grpcClientList = {
    ...grpcClientList,
    ...list,
  };

  fastify.addHook('onClose', onClose);

  function onClose() {
    Object.values(grpcClientList).forEach((wrapper) => {
      wrapper.close();
    });
  }
};

export default fp(grpcClient, {
  fastify: '>=3',
  name: '@grpc.ts/fastify-client',
});

declare module 'fastify' {
  export interface FastifyInstance {
    grpcClient: {
      getService: TGetServiceFunc;
    };
  }
}
