/** biome-ignore-all lint/style/useNamingConvention: generated names */
import { stripTypeScriptTypes } from 'node:module';

import { createExportEnums } from '../../../tasks/createContent/createExportEnums';
import { createExportMessages } from '../../../tasks/createContent/createExportMessages';
import { createExportPackageName } from '../../../tasks/createContent/createExportPackageName';
import { createExportServices } from '../../../tasks/createContent/createExportServices';
import { createImports } from '../../../tasks/createContent/createImports';
import type { TSymbolIndex } from '../../../tasks/createContent/interface';

const symbols: TSymbolIndex = new Map([
  [
    'example.Request',
    {
      filePath: 'main.proto',
      packageName: 'example',
      name: 'Request',
      kind: 'message',
    },
  ],
  [
    'example.Response',
    {
      filePath: 'main.proto',
      packageName: 'example',
      name: 'Response',
      kind: 'message',
    },
  ],
  [
    'shared.Item',
    {
      filePath: 'shared.proto',
      packageName: 'shared',
      name: 'Item',
      kind: 'message',
    },
  ],
  [
    'example.Status',
    {
      filePath: 'main.proto',
      packageName: 'example',
      name: 'Status',
      kind: 'enum',
    },
  ],
]);
const context = {
  filePath: 'main.proto',
  packageName: 'example',
  symbols,
  external: ['external'],
};

describe('#createExportEnums', () => {
  suite('when an enum contains numeric members', () => {
    it('preserves forward and reverse mappings', async () => {
      const content = createExportEnums({
        enums: [
          [
            'Status',
            [
              {
                NOT_READY: 0,
                READY: 2,
              },
            ],
          ],
        ],
      });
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
      expect(content).toContain('export type TStatus');
    });
  });

  suite('when the proto contains no enum members', () => {
    it('omits empty declarations', () => {
      expect(
        createExportEnums({
          enums: [],
        }),
      ).toBe('');
    });
  });
});

describe('#createExportMessages', () => {
  const numeric = [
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
  ];

  for (const [type, expected] of [
    ...numeric.map((type) => {
      return [type, 'number'];
    }),
    ['bool', 'boolean'],
    ['bytes', 'number[]'],
    ['string', 'string'],
    ['external.Unknown', 'unknown'],
    ['example.Request', 'IRequest'],
    ['example.Status', 'number'],
    ['google.protobuf.Timestamp', 'GrpcTimestamp'],
  ]) {
    suite(`when a message field uses ${type}`, () => {
      it(`renders ${type} as ${expected}`, () => {
        const result = createExportMessages({
          ...context,
          messages: [
            [
              'Request',
              [
                {
                  name: 'value',
                  type: type as string,
                  optional: false,
                },
              ],
            ],
          ],
        });

        expect(result.content).toContain(`value: ${expected};`);
      });
    });
  }

  suite('when a repeated field refers to an imported message', () => {
    it('tracks the owning file of an imported repeated message', () => {
      const result = createExportMessages({
        ...context,
        messages: [
          [
            'Request',
            [
              {
                name: 'items',
                type: 'shared.Item',
                optional: true,
                rule: 'repeated',
              },
            ],
          ],
        ],
      });

      expect(result.content).toContain('items?: ISharedItem[];');
      expect(result.imports).toEqual([
        {
          filePath: 'shared.proto',
          name: 'IItem',
          alias: 'ISharedItem',
        },
      ]);
    });
  });

  suite('when a field references an unresolved declaration', () => {
    it('reports an unresolved declaration instead of inventing an interface', () => {
      expect(() =>
        createExportMessages({
          ...context,
          messages: [
            [
              'Request',
              [
                {
                  name: 'value',
                  type: 'missing.Item',
                  optional: false,
                },
              ],
            ],
          ],
        }),
      ).toThrow('Cannot resolve type "missing.Item"');
    });
  });
});

describe('#createExportServices', () => {
  for (const [requestType, expected, empty] of [
    ['Request', 'IRequest', false],
    ['google.protobuf.Empty', '{}', true],
    ['external.Request', 'unknown', false],
    ['shared.Item', 'ISharedItem', false],
  ] as const) {
    suite(`when the RPC request type is ${requestType}`, () => {
      it(`resolves RPC request ${requestType}`, () => {
        const result = createExportServices({
          ...context,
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
        });

        expect(result.content).toContain("ECHO_SERVICE = 'EchoService'");
        expect(result.content).toContain(
          `SendMessage(params: ${expected}, metadata?: Metadata): Promise<IResponse>`,
        );
        expect(result.content).toContain(
          `sendMessage(params: ${expected}, metadata?: Metadata): Promise<IResponse>`,
        );
        expect(result.hasBanType).toBe(empty);
      });
    });
  }
});

describe('#createImports', () => {
  suite('when a file references only external message declarations', () => {
    it('imports cross-file messages without services or timestamps', () => {
      const content = createImports({
        outputPath: 'main.interface',
        hasBanType: false,
        hasService: false,
        hasUnaryMethod: false,
        hasGrpcTimestamp: false,
        imports: [
          {
            filePath: 'shared.proto',
            name: 'IItem',
            alias: 'ISharedItem',
          },
        ],
        outputPaths: new Map([['shared.proto', 'shared.interface']]),
        streamImports: [],
      });

      expect(content).toBe(
        "import type { IItem as ISharedItem } from './shared.interface';",
      );
    });
  });

  suite('when the file has no external type references', () => {
    it('omits unused imports', () => {
      expect(
        createImports({
          outputPath: 'main.interface',
          hasBanType: false,
          hasService: false,
          hasUnaryMethod: false,
          hasGrpcTimestamp: false,
          imports: [],
          outputPaths: new Map(),
          streamImports: [],
        }),
      ).toBe('');
    });
  });
});

describe('#createExportPackageName', () => {
  suite('when the package name is supplied or omitted', () => {
    it('exports the exact package name and omits anonymous packages', () => {
      expect(createExportPackageName('example.v1')).toBe(
        "export const PACKAGE_NAME = 'example.v1'\n\n",
      );
      expect(createExportPackageName('')).toBe('');
    });
  });
});
