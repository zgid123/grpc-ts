import { writeFile } from 'node:fs/promises';

import type {
  IFormatterConfigProps,
  IMonorepoOutputProps,
} from '../../../../interface';
import { format } from '../../../../utils/formatter';
import type { IGeneratedFilesProps } from '../../interface';
import { createMonorepoRootDirPath } from '../utils';
import { createTsdownConfig } from './tsdown';
import { createTsupConfig } from './tsup';

interface ICreateCompilerConfigParams {
  config: IMonorepoOutputProps;
  generatedFiles?: IGeneratedFilesProps[];
  buildDir?: string;
  formatter?: IFormatterConfigProps;
}

export async function createCompilerConfig({
  config,
  generatedFiles = [],
  buildDir = 'dist',
  formatter,
}: ICreateCompilerConfigParams): Promise<void> {
  const { compiler, multiEntries } = config;

  if (!compiler) {
    return;
  }

  const { engine, options } = compiler;
  const rootDirPath = createMonorepoRootDirPath(config);
  const entry = multiEntries
    ? Object.fromEntries(
        generatedFiles.map(({ filename }) => {
          return [filename, `src/${filename}.ts`];
        }),
      )
    : ['src/index.ts'];
  const content =
    engine === 'tsdown'
      ? createTsdownConfig({
          entry,
          buildDir,
          options,
        })
      : createTsupConfig({
          entry,
          buildDir,
          options,
        });
  const filePath = `${rootDirPath}/${engine}.config.ts`;

  await writeFile(
    filePath,
    await format({
      content,
      filePath,
      formatter,
    }),
  );
}
