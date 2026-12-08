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
    const providers: ValueProvider<ServiceClient>[] = [];

    for (const [clientName, client] of Object.entries(clients)) {
      for (const [packageName, services] of Object.entries(
        client.getPackages(),
      )) {
        for (const [serviceName, service] of Object.entries(services)) {
          const lifecycle: OnApplicationShutdown = {
            onApplicationShutdown(): void {
              service.close();
            },
          };

          providers.push({
            provide: normalizePattern({
              serviceName,
              clientName,
              packageName,
            }),
            useValue: Object.assign(service, lifecycle),
          });
        }
      }
    }

    return providers;
  }
}
