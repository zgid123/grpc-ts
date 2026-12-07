import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { credentials, makeGenericClientConstructor } from '@grpc/grpc-js';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import {
  convertChannelOptions,
  extractPackage,
  isGrpcService,
  loadPackage,
  makeServiceClients,
} from '../internalUtils';

describe('#convertChannelOptions', () => {
  suite('when channel options use camel-case names', () => {
    it('maps options and special transport settings to gRPC keys', () => {
      expect(
        convertChannelOptions({
          keepaliveTimeMs: 5_000,
          enableRetries: 0,
          maxSessionMemory: 128,
          defaultCompressionAlgorithm: 'gzip',
        }),
      ).toEqual({
        'grpc.keepalive_time_ms': 5_000,
        'grpc.enable_retries': 0,
        'grpc-node.max_session_memory': 128,
        'grpc.default_compression_algorithm': 2,
      });
    });
  });

  for (const [algorithm, expected] of [
    ['identity', 0],
    ['deflate', 1],
  ] as const) {
    suite(`when compression is ${algorithm}`, () => {
      it('uses the corresponding gRPC compression code', () => {
        expect(
          convertChannelOptions({
            defaultCompressionAlgorithm: algorithm,
          })['grpc.default_compression_algorithm'],
        ).toBe(expected);
      });
    });
  }

  suite('when options are empty', () => {
    it('leaves special options undefined', () => {
      expect(convertChannelOptions({})).toEqual({
        'grpc-node.max_session_memory': undefined,
        'grpc.default_compression_algorithm': undefined,
      });
    });
  });
});

describe('#extractPackage', () => {
  suite('when the package path is nested', () => {
    it('returns the nested object without copying it', () => {
      const nested = {};
      const object = {
        example: {
          v1: nested,
        },
      };

      expect(extractPackage(object, 'example.v1')).toBe(nested);
      expect(extractPackage(object, '')).toBe(object);
    });
  });
  suite('when the package path does not exist', () => {
    it('reports the requested package instead of failing during traversal', () => {
      expect(() => extractPackage({}, 'missing.nested')).toThrow(
        'Cannot find package missing.nested',
      );
    });
  });
});

describe('#loadPackage', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'grpc-package-'));

    await writeFile(
      join(directory, 'one.proto'),
      'syntax = "proto3"; package example.v1; message Message { string text = 1; } service First { rpc Send(Message) returns(Message); }',
    );
    await writeFile(
      join(directory, 'two.proto'),
      'syntax = "proto3"; package example.v1; message Message { string text = 1; } service Second { rpc Send(Message) returns(Message); }',
    );
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  suite('when files contribute services to the same package', () => {
    it('merges service constructors while excluding protobuf messages', async () => {
      const result = await loadPackage({
        package: ['one', 'two'].map((name) => {
          return {
            protoPath: join(directory, `${name}.proto`),
            packageName: 'example.v1',
          };
        }),
      });

      expect(Object.keys(result['example.v1'] ?? {}).sort()).toEqual([
        'First',
        'Second',
      ]);
      expect(isGrpcService(result['example.v1']?.First)).toBe(true);
      expect(isGrpcService({})).toBe(false);
      expect(isGrpcService(null)).toBe(false);
      expect(isGrpcService(() => undefined)).toBe(false);
    });
  });

  suite('when the proto file cannot be loaded', () => {
    it('rejects rather than returning an empty package', async () => {
      await expect(
        loadPackage({
          package: {
            protoPath: join(directory, 'missing.proto'),
          },
        }),
      ).rejects.toThrow();
    });
  });
});

const unary = {
  path: '/Echo/Say',
  requestStream: false,
  responseStream: false,
  requestSerialize: (value: Buffer) => value,
  responseSerialize: (value: Buffer) => value,
  requestDeserialize: (value: Buffer) => value,
  responseDeserialize: (value: Buffer) => value,
  originalName: 'sayMessage',
};

class Echo extends makeGenericClientConstructor({}, 'echo') {
  static serviceName = 'Echo';
  static service = {
    say: unary,
    watch: {
      ...unary,
      path: '/Echo/Watch',
      originalName: 'watch',
      responseStream: true,
    },
  };

  readonly #prefix = 'echo:';

  say(text: string, callback: (error: Error | null, value?: string) => void) {
    if (!text) {
      callback(new Error('empty message'));
      return;
    }

    callback(null, this.#prefix + text);
  }

  watch() {
    return new PassThrough();
  }
}

function createEcho() {
  const clients = makeServiceClients({
    url: 'localhost:0',
    options: {},
    packageDefs: {
      example: {
        echo: Echo,
      },
    },
    credentials: credentials.createInsecure(),
  });
  const echo = clients.example?.echo;

  if (!echo) {
    throw new Error('Missing example.Echo');
  }

  return echo;
}

describe('#makeServiceClients', () => {
  suite('when adapting a unary RPC with an alias', () => {
    it('binds the client and propagates callback results and errors through promises', async () => {
      const echo = createEcho();

      try {
        await expect(echo.say?.('hello')).resolves.toBe('echo:hello');
        await expect(echo.sayMessage?.('world')).resolves.toBe('echo:world');
        await expect(echo.sayMessage?.('')).rejects.toThrow('empty message');
      } finally {
        echo.close();
      }
    });
  });

  suite('when a service also has a streaming RPC', () => {
    it('returns the stream synchronously', () => {
      const echo = createEcho();

      try {
        const stream = echo.watch?.();

        expect(stream).toBeInstanceOf(PassThrough);
        stream.destroy();
      } finally {
        echo.close();
      }
    });
  });
});
