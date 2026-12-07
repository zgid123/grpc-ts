import { mkdir, readFile, writeFile } from 'node:fs/promises';

import type { IProtoDataProps, TConfigParams } from '../../interface';
import { format } from '../../utils/formatter';
import { combine } from '../../utils/stringUtils';
import { createExportEnums } from './createExportEnums';
import { createExportMessages } from './createExportMessages';
import { createExportPackageName } from './createExportPackageName';
import { createExportServices } from './createExportServices';
import { createImports } from './createImports';
import {
  createCompilerConfig,
  createMonorepoRootDirPath,
  createMonorepoStructure,
} from './createMonorepo';
import type {
  ICachedPackageOutputsProps,
  ICachedTypesProps,
  IGeneratedFilesProps,
  IPackageExportsProps,
} from './interface';

export async function createContent(
  groupedData: IProtoDataProps[][],
  config: TConfigParams,
): Promise<void> {
  const { output, buildDir = 'dist', monorepo, formatter } = config;
  const cachedTypes: ICachedTypesProps = {};
  const cachedPackageOutputs: ICachedPackageOutputsProps = {};
  let outputDir = output;
  let monorepoRootDir: string | undefined;
  const generatedFilenames: IGeneratedFilesProps[] = [];

  if (monorepo) {
    monorepoRootDir = createMonorepoRootDirPath(monorepo);
    outputDir = combine({ joinWith: '/' }, monorepoRootDir, 'src');

    await createMonorepoStructure({
      config: monorepo,
      formatter,
    });
  }

  for (const groupedDatumn of groupedData) {
    await Promise.all(
      groupedDatumn.map(async (protoData) => {
        const { data, filePath, packageName, ownedMessages } = protoData;
        const { enums, messages, services } = data;

        const packageNameContent = createExportPackageName(packageName);

        const [enumsContent, cachedEnums] = createExportEnums(enums);

        const [messagesContent, hasGrpcTimestamp, messageDependentTypes] =
          createExportMessages({
            messages,
            cachedEnums,
            cachedTypes,
            ownedMessages,
          });

        const [
          servicesContent,
          hasBanType,
          serviceDependentTypes,
          streamImports,
        ] = createExportServices({
          services,
          cachedTypes,
          ownedMessages,
        });

        const importsContent = createImports({
          streamImports,
          hasBanType,
          hasGrpcTimestamp,
          cachedPackageOutputs,
          messageDependentTypes,
          serviceDependentTypes,
          hasService: services.length > 0,
          hasUnaryMethod: services.some(([, methods]) => {
            return methods.some(
              (method) => !method.requestStream && !method.responseStream,
            );
          }),
        });

        const fileContent = combine(
          { joinWith: '\n' },
          importsContent,
          '\n',
          packageNameContent,
          enumsContent,
          messagesContent,
          servicesContent,
        );

        Object.keys(ownedMessages).forEach((ownedMessage) => {
          const key = combine({ joinWith: '.' }, packageName, ownedMessage);

          cachedTypes[key] = {
            filePath,
            packageName,
            messageName: ownedMessage,
          };
        });

        const fileNameWithoutExt = combine(
          {
            joinWith: '.',
          },
          filePath.slice(
            filePath.lastIndexOf('/') + 1,
            filePath.length - '.proto'.length,
          ),
          'interface',
        );

        const fileName = combine(
          {
            joinWith: '.',
          },
          fileNameWithoutExt,
          'ts',
        );

        cachedPackageOutputs[packageName] = fileName;

        await mkdir(outputDir, { recursive: true });

        const interfaceFilename = `${outputDir}/${fileName}`;

        generatedFilenames.push({
          packageName,
          filename: fileNameWithoutExt,
        });

        await writeFile(
          interfaceFilename,
          await format({
            content: fileContent,
            filePath: interfaceFilename,
            formatter,
          }),
          'utf8',
        );

        console.log(`Created ${interfaceFilename}`);
      }),
    );
  }

  if (monorepo) {
    const { multiEntries, compiler } = monorepo;
    const { engine, options } = compiler || {};
    const hasEngine = !!engine;
    let buildDirectory = hasEngine ? buildDir : 'src';

    if (options?.outDir) {
      buildDirectory = options.outDir;
    }

    await createCompilerConfig({
      config: monorepo,
      generatedFiles: generatedFilenames,
      buildDir,
      formatter,
    });

    const { content, exports, typesVersions } = generatedFilenames.reduce<{
      content: string[];
      exports: Required<IPackageExportsProps>['exports'];
      typesVersions: Required<IPackageExportsProps>['typesVersions']['*'];
    }>(
      (result, { packageName, filename }) => {
        result.content.push(`export * from './${filename}';`);

        result.exports[`./${packageName}`] =
          `./${buildDirectory}/${filename}.${hasEngine ? 'js' : 'ts'}`;

        result.typesVersions[`${packageName}`] = [
          `./${buildDirectory}/${filename}.${hasEngine ? 'd.ts' : 'ts'}`,
        ];

        return result;
      },
      {
        exports: {},
        content: [],
        typesVersions: {},
      },
    );

    let packageExports: IPackageExportsProps = {};

    if (!multiEntries) {
      const singleEntryFilename = `${monorepoRootDir}/src/index.ts`;

      await writeFile(
        singleEntryFilename,
        await format({
          content: combine(
            {
              joinWith: '\n',
            },
            ...content,
          ),
          filePath: singleEntryFilename,
          formatter,
        }),
      );

      packageExports = {
        main: hasEngine ? `./${buildDirectory}/index.js` : './src/index.ts',
        types: hasEngine ? `./${buildDirectory}/index.d.ts` : './src/index.ts',
      };
    } else {
      packageExports = {
        exports,
        typesVersions: {
          '*': typesVersions,
        },
      };
    }

    if (engine) {
      packageExports.scripts = {
        build: engine,
      };
      packageExports.devDependencies = {
        [engine]: engine === 'tsup' ? '8.3.6' : '0.23.2',
      };
    }

    const packageJson = JSON.parse(
      await readFile(`${monorepoRootDir}/package.json`, 'utf-8'),
    );

    Object.assign(packageJson, packageExports);

    await writeFile(
      `${monorepoRootDir}/package.json`,
      await format({
        content: JSON.stringify(packageJson),
        filePath: `${monorepoRootDir}/package.json`,
        formatter,
      }),
      'utf-8',
    );
  }
}
