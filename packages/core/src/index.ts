export { createSecureContext } from 'node:tls';
export {
  type CallOptions,
  ChannelCredentials,
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  credentials,
  Metadata,
  type Server,
  ServerCredentials,
  type ServerUnaryCall,
  type ServiceError,
  StatusBuilder,
  type StatusObject,
  status,
} from '@grpc/grpc-js';
export type { ServiceClient } from '@grpc/grpc-js/build/src/make-client';
export type { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';

export * from './client';
export * from './dataType';
export type { TUnaryCallback, TUnaryHandlerFunc } from './handler';
export type {
  IChannelOptionsProps,
  IPackageProps,
  TCompressionAlgorithms,
} from './interface';
export * from './server';
export * from './utils';
