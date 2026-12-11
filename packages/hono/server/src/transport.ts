import { Http2ServerRequest, Http2ServerResponse } from 'node:http2';
import { finished } from 'node:stream/promises';
import {
  type ConnectRouter,
  type ContextValues,
  createConnectRouter,
} from '@connectrpc/connect';
import type { UniversalHandler } from '@connectrpc/connect/protocol';
import {
  compressionGzip,
  universalRequestFromNodeRequest,
  universalResponseToNodeResponse,
} from '@connectrpc/connect-node';
import { RESPONSE_ALREADY_SENT } from '@hono/node-server/utils/response';
import type { Context, Env } from 'hono';

export function createGrpcRouter(): ConnectRouter {
  return createConnectRouter({
    grpc: true,
    grpcWeb: false,
    connect: false,
    acceptCompression: [compressionGzip],
  });
}

export async function sendGrpcResponse<E extends Env>(
  context: Context<E>,
  handler: UniversalHandler,
  values?: ContextValues,
): Promise<Response> {
  const bindings: unknown = context.env;

  if (
    !bindings ||
    typeof bindings !== 'object' ||
    !('incoming' in bindings) ||
    !(bindings.incoming instanceof Http2ServerRequest) ||
    !('outgoing' in bindings) ||
    !(bindings.outgoing instanceof Http2ServerResponse)
  ) {
    return context.text('Native gRPC requires HTTP/2', 505);
  }

  const { incoming, outgoing } = bindings;
  const request = universalRequestFromNodeRequest(
    incoming,
    outgoing,
    undefined,
    values,
  );
  const response = await handler(request);

  try {
    await Promise.race([
      finished(outgoing, {
        cleanup: true,
      }),
      universalResponseToNodeResponse(response, outgoing),
    ]);
  } catch (error) {
    if (!outgoing.headersSent && !outgoing.destroyed) {
      throw error;
    }

    outgoing.destroy();
  }

  return RESPONSE_ALREADY_SENT;
}
