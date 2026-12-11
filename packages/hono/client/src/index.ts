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

import { createClients } from '@grpc.ts/client-commons';
import type { IGrpcClientProps, ServiceClient } from '@grpc.ts/core';
import type { MiddlewareHandler } from 'hono';

interface ILookupOptions {
  clientName?: string;
  packageName?: string;
}

export interface IGrpcClient {
  getService<T extends ServiceClient = ServiceClient>(
    serviceName: string,
    options?: ILookupOptions,
  ): T | undefined;
}

export interface IGrpcClientEnv {
  // biome-ignore lint/style/useNamingConvention: Hono defines this environment key.
  Variables: {
    grpcClient: IGrpcClient;
  };
}

export interface IHonoGrpcClient extends IGrpcClient {
  middleware: MiddlewareHandler<IGrpcClientEnv>;
  close(): void;
}

export async function createHonoGrpcClient(
  options: IGrpcClientProps | IGrpcClientProps[],
): Promise<IHonoGrpcClient> {
  const clients = new Map(Object.entries(await createClients(options)));
  const lookup: IGrpcClient = {
    getService<T extends ServiceClient>(
      serviceName: string,
      { clientName = '', packageName }: ILookupOptions = {},
    ) {
      return clients.get(clientName)?.getService<T>(serviceName, {
        packageName,
      });
    },
  };

  return {
    ...lookup,
    async middleware(context, next) {
      context.set('grpcClient', lookup);

      await next();
    },
    close() {
      for (const client of clients.values()) {
        client.close();
      }

      clients.clear();
    },
  };
}
