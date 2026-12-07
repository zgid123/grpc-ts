import type { IGrpcServerListProps, IGrpcServerProps } from '@grpc.ts/core';
import { createServer } from '@grpc.ts/core';

export async function createServers(
  options: IGrpcServerProps | IGrpcServerProps[],
): Promise<IGrpcServerListProps> {
  const configurations = Array.isArray(options) ? options : [options];
  const names = new Set<string>();

  for (const { serverName = '' } of configurations) {
    if (names.has(serverName)) {
      throw new Error(`Duplicate server name: ${serverName || '(default)'}`);
    }

    names.add(serverName);
  }

  const results = await Promise.allSettled(
    configurations.map(async ({ serverName = '', ...config }) => {
      try {
        const instance = await createServer(config);

        return {
          name: serverName,
          instance,
        };
      } catch (cause) {
        throw new Error(`Cannot create server: ${serverName || '(default)'}`, {
          cause,
        });
      }
    }),
  );

  const errors: unknown[] = [];
  const servers: IGrpcServerListProps = {};

  for (const result of results) {
    if (result.status === 'rejected') {
      errors.push(result.reason);
    } else {
      const { name, instance } = result.value;
      Object.defineProperty(servers, name, {
        value: instance,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  }

  if (errors.length) {
    for (const instance of Object.values(servers)) {
      instance.server.forceShutdown();
    }

    throw new AggregateError(errors, 'Cannot create servers');
  }

  return servers;
}
