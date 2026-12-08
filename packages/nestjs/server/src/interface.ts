import type { IAddUnaryHandlerOptionsProps } from '@grpc.ts/core';

export type TGrpcHandlerType =
  | 'unary'
  | 'serverStream'
  | 'clientStream'
  | 'bidi';

export interface ISubscribeParams {
  rpcName: string;
  serviceName: string;
  type?: TGrpcHandlerType;
  serverName?: string;
  options?: IAddUnaryHandlerOptionsProps;
}

export interface IGrpcMethodOptions {
  serviceName: string;
  rpcName?: string;
  serverName?: string;
  options?: IAddUnaryHandlerOptionsProps;
}

export const GRPC_TRANSPORT = Symbol.for('@grpc.ts/nestjs-server');
