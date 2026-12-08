import type {
  IGrpcServerListProps,
  IGrpcServerProps,
  IServerWrapperProps,
  Metadata,
  ServerDuplexStream,
  ServerReadableStream,
  ServerUnaryCall,
  ServerWritableStream,
  TUnaryCallback,
} from '@grpc.ts/core';
import { createServers } from '@grpc.ts/server-commons';
import type { CustomTransportStrategy } from '@nestjs/microservices';
import { fromEvent, isObservable, lastValueFrom, takeUntil } from 'rxjs';

import { GRPC_TRANSPORT, type ISubscribeParams } from './interface';

type TCall =
  | ServerUnaryCall<unknown, unknown>
  | ServerWritableStream<unknown, unknown>
  | ServerReadableStream<unknown, unknown>
  | ServerDuplexStream<unknown, unknown>;
type TMessageHandler = (
  data: unknown,
  metadata: Metadata,
  call: TCall,
  callback?: TUnaryCallback<unknown>,
) => unknown;
type TOptions = IGrpcServerProps | IGrpcServerProps[];

interface IRegistration {
  pattern: ISubscribeParams;
  handler: TMessageHandler;
}

interface ICreateServiceReturnProps {
  strategy: GrpcServer;
}

export class GrpcServer implements CustomTransportStrategy {
  public readonly transportId = GRPC_TRANSPORT;
  #options: TOptions;
  #grpcServers: IGrpcServerListProps = {};
  #registrations: IRegistration[] = [];
  #closePromise?: Promise<void>;

  constructor(options: TOptions) {
    this.#options = options;
  }

  public static createService(options: TOptions): ICreateServiceReturnProps {
    return {
      strategy: new GrpcServer(options),
    };
  }

  public addHandler(
    pattern: ISubscribeParams & { isGrpc?: boolean },
    handler: TMessageHandler,
    isEventHandler = false,
    _extras: Record<string, unknown> = {},
  ): void {
    if (!pattern || typeof pattern !== 'object' || !pattern.isGrpc) {
      return;
    }

    if (isEventHandler) {
      throw new Error('gRPC methods cannot be event handlers');
    }

    this.#registrations.push({
      pattern,
      handler,
    });
  }

  public async listen(callback: (error?: unknown) => void): Promise<void> {
    try {
      this.#grpcServers = await createServers(this.#options);

      this.#closePromise = undefined;

      for (const { pattern, handler } of this.#registrations) {
        const server = this.#grpcServers[pattern.serverName ?? ''];

        if (!server) {
          throw new Error(
            `Unknown server ${pattern.serverName ?? '(default)'}`,
          );
        }

        this.#register(server, pattern, handler);
      }
    } catch (error) {
      for (const { server } of Object.values(this.#grpcServers)) {
        server.forceShutdown();
      }

      this.#grpcServers = {};
      callback(error);
      return;
    }

    callback();
  }

  public close(): Promise<void> {
    this.#closePromise ??= this.#closeServers();

    return this.#closePromise;
  }

  async #closeServers(): Promise<void> {
    const servers = Object.values(this.#grpcServers);
    this.#grpcServers = {};

    await Promise.all(
      servers.map(({ server }) => {
        return new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            server.forceShutdown();
            resolve();
          }, 5_000);

          server.tryShutdown(() => {
            clearTimeout(timeout);
            resolve();
          });
        });
      }),
    );
  }

  #register(
    server: IServerWrapperProps,
    { serviceName, rpcName, type = 'unary', options }: ISubscribeParams,
    handler: TMessageHandler,
  ): void {
    switch (type) {
      case 'unary':
        server.addUnaryHandler(
          serviceName,
          rpcName,
          (request, metadata, call, callback) => {
            return this.#invoke(handler, request, metadata, call, callback);
          },
          options,
        );
        break;
      case 'serverStream':
        server.addServerStreamingHandler(
          serviceName,
          rpcName,
          async (call) => {
            await this.#invoke(handler, call.request, call.metadata, call);
          },
          options,
        );
        break;
      case 'clientStream':
        server.addClientStreamingHandler(
          serviceName,
          rpcName,
          async (call, callback) => {
            await this.#invoke(handler, call, call.metadata, call, callback);
          },
          options,
        );
        break;
      case 'bidi':
        server.addBidiStreamingHandler(
          serviceName,
          rpcName,
          async (call) => {
            await this.#invoke(handler, call, call.metadata, call);
          },
          options,
        );
        break;
      default:
        throw new Error(`Unsupported gRPC handler type: ${String(type)}`);
    }
  }

  async #invoke(
    handler: TMessageHandler,
    request: unknown,
    metadata: Metadata,
    call: TCall,
    callback?: TUnaryCallback<unknown>,
  ): Promise<unknown> {
    try {
      const result = await handler(request, metadata, call, callback);

      if (call.cancelled) {
        return;
      }

      if (isObservable(result)) {
        return await lastValueFrom(
          result.pipe(takeUntil(fromEvent(call, 'cancelled'))),
          {
            defaultValue: undefined,
          },
        );
      }

      return result;
    } catch (error) {
      if (error && typeof error === 'object' && !(error instanceof Error)) {
        const message =
          'details' in error
            ? String(error.details)
            : 'message' in error
              ? String(error.message)
              : 'gRPC handler failed';

        throw Object.assign(new Error(message), error);
      }

      throw error;
    }
  }
}
