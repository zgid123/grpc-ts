import { readFile, writeFile } from 'node:fs/promises';

import type { TConfigParams } from '../../interface';
import { format } from '../../utils/formatter';
import { combine } from '../../utils/stringUtils';
import {
  createCompilerConfig,
  createMonorepoRootDirPath,
} from './createMonorepo';
import type { IGeneratedFilesProps, IPackageExportsProps } from './interface';

interface IWritePackageParams {
  config: TConfigParams;
  generatedFiles: IGeneratedFilesProps[];
}

export async function writePackage({
  config,
  generatedFiles,
}: IWritePackageParams): Promise<void> {
  const { monorepo, buildDir = 'dist', formatter } = config;

  if (!monorepo) {
    return;
  }

  const monorepoRootDir = createMonorepoRootDirPath(monorepo);
  const { multiEntries, compiler } = monorepo;
  const { engine, options } = compiler || {};
  const hasEngine = !!engine;
  let buildDirectory = hasEngine ? buildDir : 'src';

  if (options?.outDir) {
    buildDirectory = options.outDir;
  }

  await createCompilerConfig({
    config: monorepo,
    generatedFiles,
    buildDir,
    formatter,
  });

  const { content, exports, typesVersions } = generatedFiles.reduce<{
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

  if (packageExports.scripts) {
    packageExports.scripts = {
      ...packageJson.scripts,
      ...packageExports.scripts,
    };
  }

  if (packageExports.devDependencies) {
    packageExports.devDependencies = {
      ...packageJson.devDependencies,
      ...packageExports.devDependencies,
    };
  }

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
