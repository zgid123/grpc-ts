export {
  type CallOptions,
  ChannelCredentials,
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createMetadata,
  createSecureContext,
  dateToGrpcTimestamp,
  GrpcTimestamp,
  grpcTimestampToDate,
  Metadata,
  type ServiceError,
  status,
} from '@grpc.ts/core';

export * from './decorators';
export * from './GrpcClient';
export { normalizePattern as grpcClientToken } from './utils';
