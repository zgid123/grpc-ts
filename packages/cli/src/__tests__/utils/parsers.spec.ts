/** biome-ignore-all lint/style/useNamingConvention: ignore */
import protobuf from 'protobufjs';
import { describe, expect, it, suite } from 'vitest';

import { parse } from '../../utils/parsers';

const definitions = `
  message Request {
    string name = 1;
    repeated int32 ids = 2;
    optional bool active = 3;
  }
  message Response { string result = 1; }
  enum Status { UNKNOWN = 0; READY = 1; }
  service Echo { rpc Send (Request) returns (Response); }
`;

function schema(packageName = '') {
  const nested = protobuf
    .parse(
      `syntax = "proto3"; ${packageName ? `package ${packageName};` : ''} ${definitions}`,
    )
    .root.toJSON().nested;

  if (!nested) {
    throw new Error('Expected test schema to contain definitions');
  }

  return nested;
}

for (const packageName of ['', 'example', 'example.v1']) {
  describe('#parse', () => {
    suite(`when definitions use ${packageName || 'the root namespace'}`, () => {
      it('extracts messages, repeated and optional fields, enums, and RPC types', () => {
        const result = parse(schema(packageName));
        const data = result.find(([name]) => name === packageName)?.[1];

        expect(data?.messages).toContainEqual([
          'Request',
          [
            {
              name: 'name',
              type: 'string',
              optional: undefined,
              rule: undefined,
            },
            {
              name: 'ids',
              type: 'int32',
              optional: undefined,
              rule: 'repeated',
            },
            {
              name: 'active',
              type: 'bool',
              optional: true,
              rule: undefined,
            },
          ],
        ]);
        expect(data?.services).toEqual([
          [
            'Echo',
            [
              {
                name: 'Send',
                requestType: 'Request',
                responseType: 'Response',
              },
            ],
          ],
        ]);
        expect(data?.enums).toEqual([
          [
            'Status',
            [
              {
                UNKNOWN: 0,
                READY: 1,
              },
            ],
          ],
        ]);
      });
    });
  });
}

describe('#parse external namespaces', () => {
  suite('when a nested package is external', () => {
    it('excludes its declarations but retains the root namespace', () => {
      expect(
        parse(schema('google.protobuf'), {
          external: ['google.protobuf'],
        }),
      ).toEqual([
        [
          '',
          {
            enums: [],
            messages: [],
            services: [],
          },
        ],
      ]);
    });
  });

  suite('when the input has no declarations', () => {
    it('returns an empty root namespace', () => {
      expect(parse({})).toEqual([
        [
          '',
          {
            enums: [],
            messages: [],
            services: [],
          },
        ],
      ]);
    });
  });
});
