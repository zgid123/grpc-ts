import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';

import type { IProtoDataProps, TConfigParams } from '../../interface';
import { createExportEnums } from './createExportEnums';
import { createExportMessages } from './createExportMessages';
import { createExportPackageName } from './createExportPackageName';
import { createExportServices } from './createExportServices';
import { createImports } from './createImports';
import { createMonorepoRootDirPath } from './createMonorepo/utils';
import type {
  IGeneratedFilesProps,
  IRenderedFile,
  TSymbolIndex,
} from './interface';

interface IRenderFilesParams {
  protoData: IProtoDataProps[];
  config: TConfigParams;
}

interface IRenderedOutput {
  files: IRenderedFile[];
  generatedFiles: IGeneratedFilesProps[];
}

export function renderFiles({
  protoData,
  config,
}: IRenderFilesParams): IRenderedOutput {
  const symbols: TSymbolIndex = new Map();
  const outputPaths = new Map<string, string>();
  const outputOwners = new Map<string, string>();
  const generatedFiles: IGeneratedFilesProps[] = [];
  const outputDirectory = config.monorepo
    ? join(createMonorepoRootDirPath(config.monorepo), 'src')
    : config.output;

  for (const proto of protoData) {
    const sourcePath =
      config.src === undefined
        ? basename(proto.filePath)
        : relative(resolve(config.src), proto.filePath);

    if (
      sourcePath === '..' ||
      sourcePath.startsWith(`..${sep}`) ||
      isAbsolute(sourcePath)
    ) {
      throw new Error(
        `Proto file ${proto.filePath} is outside src ${resolve(config.src ?? '.')}`,
      );
    }

    const filename = `${sourcePath.slice(0, -'.proto'.length)}.interface`
      .split(sep)
      .join('/');
    const owner = outputOwners.get(filename);

    if (owner) {
      throw new Error(
        `Duplicate output ${filename}.ts from ${owner} and ${proto.filePath}`,
      );
    }

    outputOwners.set(filename, proto.filePath);
    outputPaths.set(proto.filePath, filename);
    generatedFiles.push({
      filename,
      packageName: proto.packageName,
    });

    for (const kind of ['message', 'enum'] as const) {
      const declarations =
        kind === 'message' ? proto.data.messages : proto.data.enums;

      for (const [name] of declarations) {
        const qualifiedName = [proto.packageName, name]
          .filter(Boolean)
          .join('.');

        if (symbols.has(qualifiedName)) {
          throw new Error(`Duplicate protobuf declaration ${qualifiedName}`);
        }

        symbols.set(qualifiedName, {
          filePath: proto.filePath,
          packageName: proto.packageName,
          name,
          kind,
        });
      }
    }
  }

  const files = protoData.map((proto) => {
    const context = {
      filePath: proto.filePath,
      packageName: proto.packageName,
      symbols,
      external: config.external,
    };
    const messages = createExportMessages({
      ...context,
      messages: proto.data.messages,
    });
    const services = createExportServices({
      ...context,
      services: proto.data.services,
    });
    const imports = createImports({
      outputPath: outputPaths.get(proto.filePath) as string,
      hasBanType: services.hasBanType,
      hasService: proto.data.services.length > 0,
      hasUnaryMethod: proto.data.services.some(([, methods]) => {
        return methods.some(
          (method) => !method.requestStream && !method.responseStream,
        );
      }),
      hasGrpcTimestamp: messages.hasGrpcTimestamp || services.hasGrpcTimestamp,
      imports: [...messages.imports, ...services.imports],
      outputPaths,
      streamImports: services.streamImports,
    });

    return {
      path: join(outputDirectory, `${outputPaths.get(proto.filePath)}.ts`),
      content: [
        imports,
        createExportPackageName(proto.packageName),
        createExportEnums({
          enums: proto.data.enums,
        }),
        messages.content,
        services.content,
      ]
        .filter(Boolean)
        .join('\n\n'),
    };
  });

  return {
    files,
    generatedFiles,
  };
}
