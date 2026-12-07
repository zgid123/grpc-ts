import { type ChannelCredentials, credentials } from '@grpc/grpc-js';
import type { ServiceClient } from '@grpc/grpc-js/build/src/make-client';

import type { IConnectionOptions } from './interface';
import { loadPackage, makeServiceClients } from './internalUtils';

export interface IClientProps extends IConnectionOptions {
  credentials?: ChannelCredentials;
}

export interface IClientsProps {
  [key: string]: {
    [key: string]: ServiceClient;
  };
}

interface IGetServiceOptionsProps {
  packageName?: string;
}

export type TGetServiceFunc = <T extends ServiceClient = ServiceClient>(
  serviceName: string,
  options?: IGetServiceOptionsProps,
) => T | undefined;

export interface IGrpcClientWrapperProps {
  close: () => void;
  getService: TGetServiceFunc;
  getPackages: () => IClientsProps;
}

export interface IGrpcClientProps extends IClientProps {
  clientName?: string;
}

export interface IGrpcClientListProps {
  [key: string]: IGrpcClientWrapperProps;
}

export async function createClient({
  url,
  options = {},
  credentials: creds,
  package: packageInfo,
  packageDefinitionOptions,
}: IClientProps): Promise<IGrpcClientWrapperProps> {
  const packageDefs = await loadPackage({
    package: packageInfo,
    packageDefinitionOptions,
  });

  const clients = makeServiceClients({
    url,
    options,
    packageDefs,
    credentials: creds || credentials.createInsecure(),
  });

  const getService: TGetServiceFunc = <T extends ServiceClient>(
    serviceName: string,
    options: IGetServiceOptionsProps = {},
  ): T | undefined => {
    const { packageName = '' } = options;

    return clients[packageName]?.[serviceName] as T | undefined;
  };

  const close = () => {
    Object.values(clients).forEach((client) => {
      Object.values(client).forEach((sc) => {
        sc.close();
      });
    });
  };

  const getPackages: IGrpcClientWrapperProps['getPackages'] = () => {
    return clients;
  };

  return {
    close,
    getService,
    getPackages,
  };
}
