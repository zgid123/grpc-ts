import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import type { IProtoDataProps, TConfigParams } from '../../interface';
import { format } from '../../utils/formatter';
import { createMonorepoStructure } from './createMonorepo';
import { renderFiles } from './renderFiles';
import { writePackage } from './writePackage';

interface ICreateContentParams {
  protoData: IProtoDataProps[];
  config: TConfigParams;
}

export async function createContent({
  protoData,
  config,
}: ICreateContentParams): Promise<void> {
  const { files, generatedFiles } = renderFiles({
    protoData,
    config,
  });

  if (config.monorepo?.multiEntries) {
    const packages = new Set<string>();

    for (const file of generatedFiles) {
      if (packages.has(file.packageName)) {
        throw new Error(
          `Multiple files use package "${file.packageName}"; multiEntries requires unique package names.`,
        );
      }

      packages.add(file.packageName);
    }
  }

  if (config.monorepo) {
    await createMonorepoStructure({
      config: config.monorepo,
      formatter: config.formatter,
    });
  }

  for (const file of files) {
    await mkdir(dirname(file.path), {
      recursive: true,
    });
  }

  const formatted = await Promise.all(
    files.map(async (file) => {
      const content = await format({
        content: file.content,
        filePath: file.path,
        formatter: config.formatter,
      });

      return {
        ...file,
        content,
      };
    }),
  );

  for (const file of formatted) {
    await writeFile(file.path, file.content, 'utf8');

    console.log(`Created ${file.path}`);
  }

  await writePackage({
    config,
    generatedFiles,
  });
}
