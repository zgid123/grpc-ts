import { posix } from 'node:path';

import type { ITypeImport } from './interface';

interface ICreateImportsParams {
  outputPath: string;
  hasBanType: boolean;
  hasService: boolean;
  hasUnaryMethod: boolean;
  hasGrpcTimestamp: boolean;
  imports: ITypeImport[];
  outputPaths: Map<string, string>;
  streamImports: string[];
}

export function createImports({
  outputPath,
  hasBanType,
  hasService,
  hasUnaryMethod,
  hasGrpcTimestamp,
  imports,
  outputPaths,
  streamImports,
}: ICreateImportsParams): string {
  const lines: string[] = [];
  const coreTypes = [
    hasUnaryMethod || streamImports.length ? 'Metadata' : '',
    hasGrpcTimestamp ? 'GrpcTimestamp' : '',
    hasService ? 'ServiceClient' : '',
    ...streamImports,
  ].filter(Boolean);

  if (hasBanType) {
    lines.push('/* eslint-disable @typescript-eslint/ban-types */');
  }

  if (coreTypes.length) {
    lines.push(`import type { ${coreTypes.join(', ')} } from '@grpc.ts/core';`);
  }

  const byFile = new Map<string, Set<string>>();

  for (const dependency of imports) {
    const names = byFile.get(dependency.filePath) ?? new Set<string>();
    names.add(`${dependency.name} as ${dependency.alias}`);
    byFile.set(dependency.filePath, names);
  }

  for (const [filePath, names] of byFile) {
    const output = outputPaths.get(filePath);

    if (!output) {
      throw new Error(`Missing output path for ${filePath}`);
    }

    const relativePath = posix.relative(posix.dirname(outputPath), output);
    const specifier = relativePath.startsWith('../')
      ? relativePath
      : `./${relativePath}`;
    lines.push(`import type { ${[...names].join(', ')} } from '${specifier}';`);
  }

  return lines.join('\n');
}
