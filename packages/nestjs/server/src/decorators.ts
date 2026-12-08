import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/internal';
import { Ctx, MessagePattern, Payload } from '@nestjs/microservices';

import {
  GRPC_TRANSPORT,
  type IGrpcMethodOptions,
  type TGrpcHandlerType,
} from './interface';

const GrpcCall = createParamDecorator(
  (_data: unknown, context: ExecutionContext): unknown => {
    return context.getArgByIndex(2);
  },
);
const GrpcCallback = createParamDecorator(
  (_data: unknown, context: ExecutionContext): unknown => {
    return context.getArgByIndex(3);
  },
);

function createMethodDecorator(
  type: TGrpcHandlerType,
  { rpcName, ...options }: IGrpcMethodOptions,
): MethodDecorator {
  return (target, key, descriptor) => {
    MessagePattern(
      {
        ...options,
        rpcName: rpcName ?? String(key),
        type,
        isGrpc: true,
      },
      GRPC_TRANSPORT,
    )(target, key, descriptor);

    const metadata: Record<string, { index: number }> =
      Reflect.getMetadata(ROUTE_ARGS_METADATA, target.constructor, key) ?? {};
    const explicitIndices = new Set(
      Object.values(metadata).map((parameter) => parameter.index),
    );
    const parameters =
      type === 'unary'
        ? [Payload(), Ctx(), GrpcCall(), GrpcCallback()]
        : type === 'clientStream'
          ? [GrpcCall(), GrpcCallback()]
          : [GrpcCall()];

    parameters.forEach((decorate, index) => {
      if (!explicitIndices.has(index)) {
        decorate(target, key, index);
      }
    });

    return descriptor;
  };
}

export function GrpcUnaryMethod(options: IGrpcMethodOptions): MethodDecorator {
  return createMethodDecorator('unary', options);
}

export function GrpcServerStreamingMethod(
  options: IGrpcMethodOptions,
): MethodDecorator {
  return createMethodDecorator('serverStream', options);
}

export function GrpcClientStreamingMethod(
  options: IGrpcMethodOptions,
): MethodDecorator {
  return createMethodDecorator('clientStream', options);
}

export function GrpcBidiStreamingMethod(
  options: IGrpcMethodOptions,
): MethodDecorator {
  return createMethodDecorator('bidi', options);
}
