import type { ConnectRouter } from '@connectrpc/connect';
import type { Http2Bindings } from '@hono/node-server';
import { Hono } from 'hono';

import { createGrpcRouter, sendGrpcResponse } from './transport';

export interface IGrpcServerEnv {
  // biome-ignore lint/style/useNamingConvention: Hono defines this environment key.
  Bindings: Http2Bindings;
}

export interface IHonoGrpcRoutes {
  routes(router: ConnectRouter): void;
  serverName?: string;
}

export interface IHonoGrpcServer {
  getServer(serverName?: string): Hono<IGrpcServerEnv>;
}

function wrapArray<T>(value: T | T[]): T[] {
  return Array.isArray(value) ? value : [value];
}

export function createHonoGrpcServer(
  options: IHonoGrpcRoutes | IHonoGrpcRoutes[],
): IHonoGrpcServer {
  const apps = new Map<string, Hono<IGrpcServerEnv>>();

  for (const { serverName = '', routes } of wrapArray(options)) {
    if (apps.has(serverName)) {
      throw new Error(`Duplicate server name: ${serverName || '(default)'}`);
    }

    const app = new Hono<IGrpcServerEnv>();
    const router = createGrpcRouter();
    routes(router);

    const paths = new Set<string>();

    for (const handler of router.handlers) {
      if (paths.has(handler.requestPath)) {
        throw new Error(`Duplicate gRPC route: ${handler.requestPath}`);
      }

      paths.add(handler.requestPath);
      app.post(handler.requestPath, async (context) => {
        return sendGrpcResponse(context, handler);
      });
    }

    apps.set(serverName, app);
  }

  return {
    getServer(serverName = '') {
      const app = apps.get(serverName);

      if (!app) {
        throw new Error(`Unknown server name: ${serverName || '(default)'}`);
      }

      return app;
    },
  };
}
