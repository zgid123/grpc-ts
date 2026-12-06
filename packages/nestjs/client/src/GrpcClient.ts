import { createClients } from '@grpc.ts/client-commons';
import type {
  IGrpcClientListProps,
  IGrpcClientProps,
  ServiceClient,
} from '@grpc.ts/core';
import {
  Module,
  type OnApplicationShutdown,
  type ValueProvider,
} from '@nestjs/common';

import { normalizePattern } from './utils';

interface IGrpcClientModule {
  module: typeof GrpcClient;
  providers: ValueProvider<ServiceClient>[];
  exports: ValueProvider<ServiceClient>[];
}

@Module({})
export class GrpcClient {
  public static async register(
    options: IGrpcClientProps | IGrpcClientProps[],
  ): Promise<IGrpcClientModule> {
    const clients = await createClients(options);

    const providers = this._createProviders(clients);

    return {
      module: GrpcClient,
      providers,
      exports: providers,
    };
  }

  protected static _createProviders(
    clients: IGrpcClientListProps,
  ): ValueProvider<ServiceClient>[] {
    return Object.entries(clients).reduce<ValueProvider<ServiceClient>[]>(
      (result, [clientName, clientWrapper]) => {
        Object.entries(clientWrapper.getPackages()).forEach(
          ([packageName, serviceClientWrapper]) => {
            Object.entries(serviceClientWrapper).forEach(
              ([serviceName, serviceClient]) => {
                (
                  serviceClient as unknown as OnApplicationShutdown
                ).onApplicationShutdown = serviceClient.close;

                result.push({
                  provide: normalizePattern({
                    serviceName,
                    clientName: clientName || '',
                    packageName: packageName || '',
                  }),
                  useValue: serviceClient,
                });
              },
            );
          },
        );

        return result;
      },
      [],
    );
  }
}
