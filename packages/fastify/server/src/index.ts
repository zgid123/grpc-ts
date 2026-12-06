import type {
  IAddUnaryHandlerOptionsProps,
  IGrpcServerListProps,
  IGrpcServerProps,
  Server,
  TUnaryHandlerFunc,
} from '@grpc.ts/core';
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
  ServerCredentials,
  type ServerUnaryCall,
  type ServiceError,
  StatusBuilder,
  type StatusObject,
  type Timestamp,
  type TUnaryCallback,
} from '@grpc.ts/core';

let grpcServerList: IGrpcServerListProps = {};

const getServer: TGetServerFunc = (serverName = '') => {
  return grpcServerList[serverName] as NonNullable<
    IGrpcServerListProps[string]
  >;
};

const grpcServer: FastifyPluginAsync<IGrpcServerProps> = async (
  fastify: FastifyInstance,
  options: IGrpcServerProps | IGrpcServerProps[],
) => {
  if (!fastify.hasDecorator('grpcServer')) {
    fastify.decorate('grpcServer', {
      getServer: getServer as FastifyInstance['grpcServer']['getServer'],
    });
  }

  const list = await createServers(options);

  grpcServerList = {
    ...grpcServerList,
    ...list,
  };

  fastify.addHook('onClose', onClose);

  function onClose() {
    Object.values(grpcServerList).forEach((grpcServer) => {
      grpcServer.server.forceShutdown();
    });
  }
};

export default fp(grpcServer, {
  fastify: '>=3',
  name: '@grpc.ts/fastify-server',
});

declare module 'fastify' {
  export interface FastifyInstance {
    grpcServer: {
      getServer: (serverName?: string) => {
        server: Server;
        addUnaryHandler: <TRequest = unknown>(
          serviceName: string,
          rpcName: string,
          impl: TUnaryHandlerFunc<TRequest>,
          options?: IAddUnaryHandlerOptionsProps,
        ) => void;
      };
    };
  }
}
