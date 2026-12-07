import { capitalize } from '../../utils/stringUtils';
import type { ITypeImport, TSymbolIndex } from './interface';
import { makeMessageInterface } from './utils';

interface IResolveTypeParams {
  type: string;
  filePath: string;
  packageName: string;
  symbols: TSymbolIndex;
  external: string[];
}

interface IResolvedType {
  type: string;
  timestamp: boolean;
  empty: boolean;
  dependency?: ITypeImport;
}

const scalarTypes: Record<string, string> = {
  double: 'number',
  float: 'number',
  int32: 'number',
  int64: 'number',
  uint32: 'number',
  uint64: 'number',
  sint32: 'number',
  sint64: 'number',
  fixed32: 'number',
  fixed64: 'number',
  sfixed32: 'number',
  sfixed64: 'number',
  bool: 'boolean',
  bytes: 'number[]',
  string: 'string',
};

export function resolveType({
  type,
  filePath,
  packageName,
  symbols,
  external,
}: IResolveTypeParams): IResolvedType {
  const normalized = type.replace(/^\./, '');
  const scalar = Object.hasOwn(scalarTypes, normalized)
    ? scalarTypes[normalized]
    : undefined;
  const special =
    normalized === 'google.protobuf.Timestamp'
      ? 'GrpcTimestamp'
      : normalized === 'google.protobuf.Empty'
        ? '{}'
        : undefined;

  if (scalar || special) {
    return {
      type: scalar ?? special ?? 'unknown',
      timestamp: special === 'GrpcTimestamp',
      empty: special === '{}',
    };
  }

  const symbol =
    symbols.get(`${packageName}.${normalized}`) ?? symbols.get(normalized);

  if (!symbol) {
    if (external.some((namespace) => normalized.startsWith(`${namespace}.`))) {
      return {
        type: 'unknown',
        timestamp: false,
        empty: false,
      };
    }

    throw new Error(
      `Cannot resolve type "${type}" in ${filePath}. Include its proto file in paths or mark its namespace external.`,
    );
  }

  if (symbol.kind === 'enum' || symbol.filePath === filePath) {
    return {
      type: symbol.kind === 'enum' ? 'number' : `I${capitalize(symbol.name)}`,
      timestamp: false,
      empty: false,
    };
  }

  const alias = makeMessageInterface({
    packageName: symbol.packageName,
    messageName: capitalize(symbol.name),
  });

  return {
    type: alias,
    timestamp: false,
    empty: false,
    dependency: {
      filePath: symbol.filePath,
      name: `I${capitalize(symbol.name)}`,
      alias,
    },
  };
}
