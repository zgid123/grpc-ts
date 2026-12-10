import { promisify } from 'node:util';
import {
  Server,
  ServerCredentials,
  type UntypedHandleCall,
} from '@grpc/grpc-js';

import {
  createBidiStreamingHandler,
  createClientStreamingHandler,
  createServerStreamingHandler,
  createUnaryHandler,
  type TBidiStreamingHandler,
  type TClientStreamingHandler,
  type TServerStreamingHandler,
  type TUnaryHandlerFunc,
} from './handler';
import type { IConnectionOptions } from './interface';
import { convertChannelOptions, loadPackage } from './internalUtils';

export interface IServerProps extends IConnectionOptions {
  credentials?: ServerCredentials;
}

export interface IAddUnaryHandlerOptionsProps {
  package?: string;
}

export type TAddUnaryHandlerFunc<TRequest = unknown, TResponse = unknown> = (
  serviceName: string,
  rpcName: string,
  impl: TUnaryHandlerFunc<TRequest, TResponse>,
  options?: IAddUnaryHandlerOptionsProps,
) => void;

export interface IServerWrapperProps<TRequest = unknown> {
  server: Server;
  addUnaryHandler<Request = TRequest, Response = unknown>(
    serviceName: string,
    rpcName: string,
    impl: TUnaryHandlerFunc<Request, Response>,
    options?: IAddUnaryHandlerOptionsProps,
  ): void;
  addServerStreamingHandler<Request = TRequest, Response = unknown>(
    serviceName: string,
    rpcName: string,
    impl: TServerStreamingHandler<Request, Response>,
    options?: IAddUnaryHandlerOptionsProps,
  ): void;
  addClientStreamingHandler<Request = TRequest, Response = unknown>(
    serviceName: string,
    rpcName: string,
    impl: TClientStreamingHandler<Request, Response>,
    options?: IAddUnaryHandlerOptionsProps,
  ): void;
  addBidiStreamingHandler<Request = TRequest, Response = unknown>(
    serviceName: string,
    rpcName: string,
    impl: TBidiStreamingHandler<Request, Response>,
    options?: IAddUnaryHandlerOptionsProps,
  ): void;
}

export interface IGrpcServerProps extends IServerProps {
  serverName?: string;
}

export interface IGrpcServerListProps {
  [key: string]: IServerWrapperProps;
}

export async function createServer({
  url,
  options = {},
  credentials: creds,
  package: packageInfo,
  packageDefinitionOptions,
}: IServerProps): Promise<IServerWrapperProps> {
  const packageDefs = await loadPackage({
    package: packageInfo,
    packageDefinitionOptions,
  });

  const server = new Server(convertChannelOptions(options));
  const bindAsync = promisify(server.bindAsync.bind(server));

  try {
    await bindAsync(url, creds || ServerCredentials.createInsecure());
  } catch (error) {
    server.forceShutdown();
    throw error;
  }

  const register = createRegister({
    server,
    packageDefs,
  });

  return {
    server,
    addUnaryHandler(service, rpc, impl, options) {
      register(
        'unary',
        service,
        rpc,
        createUnaryHandler({
          impl,
        }),
        options,
      );
    },
    addServerStreamingHandler(service, rpc, impl, options) {
      register(
        'serverStream',
        service,
        rpc,
        createServerStreamingHandler({
          impl,
        }),
        options,
      );
    },
    addClientStreamingHandler(service, rpc, impl, options) {
      register(
        'clientStream',
        service,
        rpc,
        createClientStreamingHandler({
          impl,
        }),
        options,
      );
    },
    addBidiStreamingHandler(service, rpc, impl, options) {
      register(
        'bidi',
        service,
        rpc,
        createBidiStreamingHandler({
          impl,
        }),
        options,
      );
    },
  };
}

interface ICreateRegisterParams {
  server: Server;
  packageDefs: Awaited<ReturnType<typeof loadPackage>>;
}

function createRegister({ server, packageDefs }: ICreateRegisterParams) {
  const registeredMethods = new Set<string>();

  return function register(
    kind: 'unary' | 'serverStream' | 'clientStream' | 'bidi',
    serviceName: string,
    rpcName: string,
    impl: UntypedHandleCall,
    opts: IAddUnaryHandlerOptionsProps = {},
  ): void {
    const { package: packageName = '' } = opts;

    const pkg = packageDefs[packageName];
    const { service } = pkg?.[serviceName] || {};

    if (!service) {
      throw new Error(`Cannot find service ${serviceName}`);
    }

    const subName = rpcName.substring(1);
    const rpcNameUpper = rpcName.charAt(0).toUpperCase() + subName;
    const rpcNameLower = rpcName.charAt(0).toLowerCase() + subName;

    if (
      !Object.hasOwn(service, rpcNameLower) &&
      !Object.hasOwn(service, rpcNameUpper)
    ) {
      throw new Error(
        `${serviceName} service does not have ${rpcName} rpc method`,
      );
    }

    const attrs = (service[rpcNameLower] ||
      service[rpcNameUpper]) as NonNullable<(typeof service)[string]>;

    if (
      attrs.requestStream !== (kind === 'clientStream' || kind === 'bidi') ||
      attrs.responseStream !== (kind === 'serverStream' || kind === 'bidi')
    ) {
      throw new Error(`${serviceName}.${rpcName} is not a ${kind} RPC`);
    }

    if (registeredMethods.has(attrs.path)) {
      return;
    }

    const registered = server.register(
      attrs.path,
      impl,
      attrs.responseSerialize,
      attrs.requestDeserialize,
      kind,
    );

    if (!registered) {
      throw new Error(`Cannot register ${serviceName}.${rpcName}`);
    }

    registeredMethods.add(attrs.path);
  };
}
