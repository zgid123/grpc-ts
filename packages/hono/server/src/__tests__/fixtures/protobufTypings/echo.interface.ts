import type {
  Metadata,
  ServiceClient,
  CallOptions,
  ClientReadableStream,
  ClientWritableStream,
  ServiceError,
  ClientDuplexStream,
} from '@grpc.ts/core';

export const PACKAGE_NAME = 'echo.v1';

export interface IMessage {
  text: string;
}

export const ECHO = 'Echo';

export interface IEcho extends ServiceClient {
  Send(params: IMessage, metadata?: Metadata): Promise<IMessage>;
  send(params: IMessage, metadata?: Metadata): Promise<IMessage>;
  Watch(
    request: IMessage,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  watch(
    request: IMessage,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  Watch(
    request: IMessage,
    metadata: Metadata,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  watch(
    request: IMessage,
    metadata: Metadata,
    options?: CallOptions,
  ): ClientReadableStream<IMessage>;
  Upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  Upload(
    metadataOrOptions: Metadata | CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  upload(
    metadataOrOptions: Metadata | CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  Upload(
    metadata: Metadata,
    options: CallOptions,
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  upload(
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
