/** biome-ignore-all lint/style/useNamingConvention: ignore */
import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it, suite } from 'vitest';

import type { IMessageProps } from '../../../interface';
import { createExportEnums } from '../../../tasks/createContent/createExportEnums';
import { createExportMessages } from '../../../tasks/createContent/createExportMessages';
import { createExportPackageName } from '../../../tasks/createContent/createExportPackageName';
import { createExportServices } from '../../../tasks/createContent/createExportServices';
import { createImports } from '../../../tasks/createContent/createImports';
import { format } from '../../../utils/formatter';

function messageField(type: string): IMessageProps {
  return {
    name: 'value',
    type,
    optional: false,
  };
}

describe('#createExportEnums', () => {
  suite('when enum names use separators', () => {
    it('generates usable forward and reverse mappings', async () => {
      const [content, cache] = createExportEnums([
        [
          'Status',
          [
            {
              NOT_READY: 0,
              READY: 2,
            },
          ],
        ],
      ]);
      const javascript = stripTypeScriptTypes(content);

      const exports = await import(
        `data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`
      );

      expect(exports.status).toEqual({
        nOTREADY: 0,
        rEADY: 2,
      });
      expect(exports.statusMapper).toEqual({
        0: 'nOTREADY',
        2: 'rEADY',
      });
      expect(cache).toEqual({
        Status: true,
      });
      expect(content).toContain('export type TStatus');
    });
  });

  suite('when there are no enums', () => {
    it('returns no declarations or cached names', () => {
      expect(createExportEnums([])).toEqual(['', {}]);
    });
  });
});

describe('#createExportMessages', () => {
  for (const type of [
    'double',
    'float',
    'int32',
    'int64',
    'uint32',
    'uint64',
    'sint32',
    'sint64',
    'fixed32',
    'fixed64',
    'sfixed32',
    'sfixed64',
  ]) {
    suite(`when a field has numeric protobuf type ${type}`, () => {
      it('emits a number property', () => {
        const [content] = createExportMessages({
          messages: [['Request', [messageField(type)]]],
          cachedEnums: {},
          cachedTypes: {},
          ownedMessages: {},
        });

        expect(content).toContain('value: number;');
      });
    });
  }

  for (const [type, expected] of [
    ['bool', 'boolean'],
    ['bytes', 'number[]'],
    ['string', 'string'],
    ['Unknown', 'IUnknown'],
    ['external.Unknown', 'unknown'],
  ]) {
    suite(`when a field has type ${type}`, () => {
      it('preserves the TypeScript representation', () => {
        const [content] = createExportMessages({
          messages: [['Request', [messageField(type as string)]]],
          cachedEnums: {},
          cachedTypes: {},
          ownedMessages: {},
        });

        expect(content).toContain(`value: ${expected};`);
      });
    });
  }

  suite('when fields include timestamps, enums, local and imported messages', () => {
    it('tracks imports and preserves optional repeated fields', () => {
      const fields = [
        'google.protobuf.Timestamp',
        'Status',
        'Item',
        'shared.Item',
      ].map((type, index) => {
        return {
          ...messageField(type),
          name: `field${index}`,
        };
      });
      const [content, hasTimestamp, dependencies] = createExportMessages({
        messages: [
          [
            'Request',
            [
              ...fields,
              {
                name: 'items',
                type: 'string',
                optional: true,
                rule: 'repeated',
              },
            ],
          ],
        ],
        cachedEnums: {
          Status: true,
        },
        cachedTypes: {
          'shared.Item': {
            filePath: 'shared.proto',
            packageName: 'shared',
            messageName: 'Item',
          },
        },
        ownedMessages: {
          Item: ['Item', []],
        },
      });

      expect(content).toContain('field0: GrpcTimestamp;');
      expect(content).toContain('field1: number;');
      expect(content).toContain('field2: IItem;');
      expect(content).toContain('field3: ISharedItem;');
      expect(content).toContain('items?: string[];');
      expect(hasTimestamp).toBe(true);
      expect(dependencies).toEqual({
        shared: ['Item'],
      });
    });
  });
});

describe('#createExportServices', () => {
  for (const [requestType, expected, empty] of [
    ['Request', 'IRequest', false],
    ['google.protobuf.Empty', '{}', true],
    ['unknown.Request', 'unknown', false],
    ['shared.Request', 'ISharedRequest', false],
  ] as const) {
    suite(`when an RPC uses ${requestType}`, () => {
      it('generates both RPC name spellings and the expected request type', () => {
        const [content, hasEmpty, dependencies] = createExportServices({
          services: [
            [
              'EchoService',
              [
                {
                  name: 'SendMessage',
                  requestType,
                  responseType: 'Response',
                },
              ],
            ],
          ],
          cachedTypes: {
            'shared.Request': {
              filePath: 'shared.proto',
              packageName: 'shared',
              messageName: 'Request',
            },
          },
          ownedMessages: {
            Request: ['Request', []],
          },
        });

        expect(content).toContain("ECHO_SERVICE = 'EchoService'");
        expect(content).toContain(
          `SendMessage(params: ${expected}, metadata?: Metadata): Promise<IResponse>`,
        );
        expect(content).toContain(
          `sendMessage(params: ${expected}, metadata?: Metadata): Promise<IResponse>`,
        );
        expect(hasEmpty).toBe(empty);
        expect(dependencies).toEqual(
          requestType === 'shared.Request'
            ? {
                shared: ['Request'],
              }
            : {},
        );
      });
    });
  }
});

describe('#createImports', () => {
  suite('when services use timestamp and external message types', () => {
    it('generates valid aliased imports from flat output files', async () => {
      const content = createImports({
        hasBanType: true,
        hasService: true,
        hasGrpcTimestamp: true,
        messageDependentTypes: {
          shared: ['Message'],
        },
        serviceDependentTypes: {
          shared: ['Request'],
        },
        cachedPackageOutputs: {
          shared: 'shared.interface.ts',
        },
      });
      const formatted = await format({
        content,
        filePath: 'generated.ts',
      });

      expect(formatted).toContain('Metadata, GrpcTimestamp, ServiceClient');
      expect(formatted).toContain('IMessage as ISharedMessage');
      expect(formatted).toContain('IRequest as ISharedRequest');
      expect(formatted).toContain("from './shared.interface'");
      expect(formatted).toContain('eslint-disable');
    });
  });

  suite('when a message-only file has neither services nor timestamps', () => {
    it('preserves the existing empty imports behavior', () => {
      expect(
        createImports({
          hasBanType: false,
          hasService: false,
          hasGrpcTimestamp: false,
          messageDependentTypes: {},
          serviceDependentTypes: {},
          cachedPackageOutputs: {},
        }),
      ).toBe('');
    });
  });
});

describe('#createExportPackageName', () => {
  suite('when a package is named', () => {
    it('exports the exact protobuf package name', () => {
      expect(createExportPackageName('example.v1')).toBe(
        "export const PACKAGE_NAME = 'example.v1'\n\n",
      );
    });
  });

  suite('when the package is anonymous', () => {
    it('omits the package constant', () => {
      expect(createExportPackageName('')).toBe('');
    });
  });
});
