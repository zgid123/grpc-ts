import { access, constants, mkdir, writeFile } from 'node:fs/promises';

import type {
  IFormatterConfigProps,
  IMonorepoOutputProps,
} from '../../../interface';
import { format } from '../../../utils/formatter';
import { createMonorepoRootDirPath } from './utils';

interface ICreateMonorepoStructureParams {
  config: IMonorepoOutputProps;
  formatter?: IFormatterConfigProps;
}

export async function createMonorepoStructure({
  config,
  formatter,
}: ICreateMonorepoStructureParams): Promise<string> {
  const { packageName } = config;
  const rootDirPath = createMonorepoRootDirPath(config);

  await mkdir(`${rootDirPath}/src`, { recursive: true });
  await createPackageJson(rootDirPath, packageName, formatter);
  await createTsConfig(rootDirPath, formatter);

  return rootDirPath;
}

async function createPackageJson(
  rootDirPath: string,
  packageName: string,
  formatter?: IFormatterConfigProps,
): Promise<void> {
  const filename = `${rootDirPath}/package.json`;

  try {
    await access(filename, constants.F_OK);
  } catch {
    const content = {
      name: packageName,
      version: '0.0.1',
      license: 'MIT',
    };

    await writeFile(
      filename,
      await format({
        content: JSON.stringify(content),
        filePath: filename,
        formatter,
      }),
      'utf8',
    );

    console.log(`Created ${filename}`);
  }
}

async function createTsConfig(
  rootDirPath: string,
  formatter?: IFormatterConfigProps,
): Promise<void> {
  const filename = `${rootDirPath}/tsconfig.json`;

  try {
    await access(filename, constants.F_OK);
  } catch {
    const content = {
      compilerOptions: {
        allowJs: true,
        allowSyntheticDefaultImports: true,
        declaration: true,
        esModuleInterop: true,
        experimentalDecorators: true,
        forceConsistentCasingInFileNames: true,
        importHelpers: true,
        isolatedModules: true,
        module: 'esnext',
        moduleResolution: 'node',
        noEmit: true,
        noUncheckedIndexedAccess: true,
        outDir: 'lib',
        removeComments: true,
        resolveJsonModule: true,
        skipLibCheck: true,
        sourceMap: false,
        strict: true,
        target: 'esnext',
        verbatimModuleSyntax: true,
      },
      include: ['src'],
      exclude: ['lib', 'node_modules'],
    };

    await writeFile(
      filename,
      await format({
        content: JSON.stringify(content),
        filePath: filename,
        formatter,
      }),
    );

    console.log(`Created ${filename}`);
  }
}
