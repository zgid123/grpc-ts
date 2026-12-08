import type {
  Metadata,
  ServiceClient,
  CallOptions,
  ClientReadableStream,
  ClientWritableStream,
  ServiceError,
  ClientDuplexStream,
} from '@grpc.ts/core';

export const PACKAGE_NAME = 'streaming.v1';

export interface IMessage {
  text: string;
}

export const STREAMING_SERVICE = 'StreamingService';

export interface IStreamingService extends ServiceClient {
  Echo(params: IMessage, metadata?: Metadata): Promise<IMessage>;
  echo(params: IMessage, metadata?: Metadata): Promise<IMessage>;
  Expand(
    request: IMessage,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  expand(
    request: IMessage,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  Expand(
    request: IMessage,
    metadata: Metadata,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  expand(
    request: IMessage,
    metadata: Metadata,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  Collect(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  collect(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  Collect(
    metadataOrOptions: Metadata | CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  collect(
    metadataOrOptions: Metadata | CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  Collect(
    metadata: Metadata,
    options: CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  collect(
    metadata: Metadata,
    options: CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  Chat(options?: CallOptions): ClientDuplexStream<IMessage, IMessage>;
  chat(options?: CallOptions): ClientDuplexStream<IMessage, IMessage>;
  Chat(
    metadata: Metadata,
    options?: CallOptions,
  ): ClientDuplexStream<IMessage, IMessage>;
  chat(
    metadata: Metadata,
    options?: CallOptions,
  ): ClientDuplexStream<IMessage, IMessage>;
}
