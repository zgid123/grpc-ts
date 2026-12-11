import type { DescMethod, MessageInitShape } from '@bufbuild/protobuf';
import type { HandlerContext, MethodImpl } from '@connectrpc/connect';
import { createWritableIterable } from '@connectrpc/connect/protocol';
import type { Context, Env } from 'hono';

import { handlerForKind } from './handlers';

function streamingHandlerForKind<
  K extends 'server_streaming' | 'bidi_streaming',
>(kind: K) {
  const register = handlerForKind(kind);

  return function registerStreaming<
    M extends DescMethod & { methodKind: K },
    E extends Env,
  >(
    method: M,
    implementation: (
      request: Parameters<MethodImpl<M>>[0],
      send: (reply: MessageInitShape<M['output']>) => Promise<void>,
      context: Context<E>,
      rpc: HandlerContext,
    ) => Promise<void>,
  ): (context: Context<E>) => Promise<Response> {
    return register<M, E>(method, (request, context, rpc) => {
      const responses = streamReplies<MessageInitShape<M['output']>>(
        rpc.signal,
        (send) => implementation(request, send, context, rpc),
      );

      return responses as ReturnType<MethodImpl<M>>;
    });
  };
}

async function* streamReplies<T>(
  signal: AbortSignal,
  produce: (send: (reply: T) => Promise<void>) => Promise<void>,
): AsyncGenerator<T> {
  signal.throwIfAborted();

  const replies = createWritableIterable<T>();
  const iterator = replies[Symbol.asyncIterator]();
  const abort = () => {
    iterator.throw?.(signal.reason);
  };
  signal.addEventListener('abort', abort, {
    once: true,
  });

  const completion = Promise.resolve().then(() => produce(replies.write));
  completion.then(replies.close, replies.close);

  try {
    yield* {
      [Symbol.asyncIterator]: () => iterator,
    };

    signal.throwIfAborted();

    await completion;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export const serverStreamingHandler =
  streamingHandlerForKind('server_streaming');

export const bidiStreamingHandler = streamingHandlerForKind('bidi_streaming');
