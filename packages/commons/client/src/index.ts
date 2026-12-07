import type { IGrpcClientListProps, IGrpcClientProps } from '@grpc.ts/core';
import { createClient } from '@grpc.ts/core';

export async function createClients(
  options: IGrpcClientProps | IGrpcClientProps[],
): Promise<IGrpcClientListProps> {
  const configurations = Array.isArray(options) ? options : [options];
  const names = new Set<string>();

  for (const { clientName = '' } of configurations) {
    if (names.has(clientName)) {
      throw new Error(`Duplicate client name: ${clientName || '(default)'}`);
    }

    names.add(clientName);
  }

  const results = await Promise.allSettled(
    configurations.map(async ({ clientName = '', ...config }) => {
      try {
        const instance = await createClient(config);

        return {
          name: clientName,
          instance,
        };
      } catch (cause) {
        throw new Error(`Cannot create client: ${clientName || '(default)'}`, {
          cause,
        });
      }
    }),
  );

  const errors: unknown[] = [];
  const clients: IGrpcClientListProps = {};

  for (const result of results) {
    if (result.status === 'rejected') {
      errors.push(result.reason);
    } else {
      const { name, instance } = result.value;
      Object.defineProperty(clients, name, {
        value: instance,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  }

  if (errors.length) {
    for (const instance of Object.values(clients)) {
      instance.close();
    }

    throw new AggregateError(errors, 'Cannot create clients');
  }

  return clients;
}
