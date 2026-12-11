import type { DescMethod } from '@bufbuild/protobuf';
import {
  createContextKey,
  createContextValues,
  type HandlerContext,
  type MethodImpl,
} from '@connectrpc/connect';
import type { Context, Env } from 'hono';

import { createGrpcRouter, sendGrpcResponse } from './transport';

type THonoRpcImplementation<M extends DescMethod, E extends Env> = (
  request: Parameters<MethodImpl<M>>[0],
  context: Context<E>,
  rpc: HandlerContext,
) => ReturnType<MethodImpl<M>>;

export function handlerForKind<K extends DescMethod['methodKind']>(kind: K) {
  return function register<
    M extends DescMethod & { methodKind: K },
    E extends Env,
  >(
    method: M,
    implementation: THonoRpcImplementation<M, E>,
  ): (context: Context<E>) => Promise<Response> {
    if (method.methodKind !== kind) {
      throw new TypeError(
        `${method.parent.typeName}/${method.name} is ${method.methodKind}, expected ${kind}`,
      );
    }

    return grpcHandler(method, implementation);
  };
}

export const unaryHandler = handlerForKind('unary');

export const serverStreamingGeneratorHandler =
  handlerForKind('server_streaming');

export const clientStreamingHandler = handlerForKind('client_streaming');

export const bidiStreamingGeneratorHandler = handlerForKind('bidi_streaming');

export function grpcHandler<M extends DescMethod, E extends Env>(
  method: M,
  implementation: THonoRpcImplementation<M, E>,
): (context: Context<E>) => Promise<Response> {
  const contextKey = createContextKey<Context<E> | undefined>(undefined);
  const router = createGrpcRouter();

  const invoke = (
    request: Parameters<MethodImpl<M>>[0],
    rpc: HandlerContext,
  ) => {
    const context = rpc.values.get(contextKey);

    if (!context) {
      throw new Error('Missing Hono request context');
    }

    return implementation(request, context, rpc);
  };

  router.rpc(method, invoke as typeof invoke & MethodImpl<M>);
  const [handler] = router.handlers;

  if (!handler) {
    throw new Error(`Could not register gRPC method ${method.name}`);
  }

  return (context) => {
    const values = createContextValues().set(contextKey, context);

    return sendGrpcResponse(context, handler, values);
  };
}
