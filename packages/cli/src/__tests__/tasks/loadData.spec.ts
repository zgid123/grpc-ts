/** biome-ignore-all lint/style/useNamingConvention: ignore */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import { loadData } from '../../tasks/loadData';

describe('#loadData', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'grpc-load-'));
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  suite('when a proto imports another package', () => {
    it('separates owned messages from imported dependencies', async () => {
      await writeFile(
        join(directory, 'shared.proto'),
        'syntax = "proto3"; package shared; message Item { string id = 1; }',
      );
      await writeFile(
        join(directory, 'main.proto'),
        'syntax = "proto3"; package main; import "shared.proto"; message Request { shared.Item item = 1; }',
      );

      const result = await loadData({
        paths: join(directory, 'main.proto'),
        output: directory,
        external: [],
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        filePath: join(directory, 'main.proto'),
        packageName: 'main',
        noDependency: false,
        ownedMessages: {
          Request: ['Request', expect.any(Array)],
        },
        dependencies: {
          shared: {
            messages: [['Item', expect.any(Array)]],
          },
        },
      });
    });
  });

  suite('when no files match the configured patterns', () => {
    it('returns no data', async () => {
      await expect(
        loadData({
          paths: [join(directory, '*.proto')],
          output: directory,
          external: [],
        }),
      ).resolves.toEqual([]);
    });
  });

  suite('when a matched file contains malformed protobuf', () => {
    it('rejects the generation input', async () => {
      await writeFile(join(directory, 'invalid.proto'), 'message {');
      await expect(
        loadData({
          paths: join(directory, '*.proto'),
          output: directory,
          external: [],
        }),
      ).rejects.toThrow();
    });
  });
});
