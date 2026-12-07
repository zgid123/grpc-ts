import type { TNamespaceMessage } from '../../interface';
import { capitalize } from '../../utils/stringUtils';
import type { ITypeImport, TSymbolIndex } from './interface';
import { resolveType } from './resolveType';

interface ICreateExportMessagesParams {
  filePath: string;
  packageName: string;
  messages: TNamespaceMessage[];
  symbols: TSymbolIndex;
  external: string[];
}

interface IMessageOutput {
  content: string;
  hasGrpcTimestamp: boolean;
  imports: ITypeImport[];
}

export function createExportMessages({
  filePath,
  packageName,
  messages,
  symbols,
  external,
}: ICreateExportMessagesParams): IMessageOutput {
  const imports: ITypeImport[] = [];
  let hasGrpcTimestamp = false;
  const content = messages
    .map(([name, fields]) => {
      const properties = fields.map((field) => {
        const resolved = resolveType({
          type: field.type,
          filePath,
          packageName,
          symbols,
          external,
        });

        if (resolved.dependency) {
          imports.push(resolved.dependency);
        }

        hasGrpcTimestamp ||= resolved.timestamp;

        return `${field.name}${field.optional ? '?' : ''}: ${resolved.type}${field.rule === 'repeated' ? '[]' : ''};`;
      });

      return `export interface I${capitalize(name)} {\n${properties.join('\n')}\n}`;
    })
    .join('\n');

  return {
    content,
    hasGrpcTimestamp,
    imports,
  };
}
