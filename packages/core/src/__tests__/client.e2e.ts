import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connectivityState } from '@grpc/grpc-js';
import { describe, expect, it, suite } from 'vitest';

import { createClient } from '../client';

describe('#createClient', () => {
  suite('when a proto package contains multiple services', () => {
    it('looks up services by package and closes every channel', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'grpc-client-'));
      const protoPath = join(directory, 'services.proto');

      try {
        await writeFile(
          protoPath,
          `syntax = "proto3"; package sample;
          message Item {}
          service First { rpc Read(Item) returns(Item); }
          service Second { rpc Write(Item) returns(Item); }`,
        );
        const client = await createClient({
          url: `unix:${join(directory, 'client.sock')}`,
          package: {
            packageName: 'sample',
            protoPath,
          },
        });

        try {
          const channels = ['First', 'Second'].map((name) => {
            const service = client.getService(name, {
              packageName: 'sample',
            });
            if (!service) {
              throw new Error(`Missing service ${name}`);
            }
            expect(client.getService(name)).toBeUndefined();
            return service.getChannel();
          });
          client.close();

          for (const channel of channels) {
            expect(channel.getConnectivityState(false)).toBe(
              connectivityState.SHUTDOWN,
            );
          }
        } finally {
          client.close();
        }
      } finally {
        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    });
  });
});
