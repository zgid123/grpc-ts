import { mkdir, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import type { IFormatterConfigProps } from '../../interface';

interface ILinkFormattersParams {
  project: string;
  engines: IFormatterConfigProps['engine'][];
}

const formatterPackages = {
  biome: '@biomejs/biome',
  oxfmt: 'oxfmt',
  prettier: 'prettier',
};

export async function linkFormatters({
  project,
  engines,
}: ILinkFormattersParams): Promise<void> {
  const require = createRequire(import.meta.url);

  for (const engine of engines) {
    const packageName = formatterPackages[engine];
    const source = dirname(require.resolve(`${packageName}/package.json`));
    const destination = join(project, 'node_modules', packageName);

    await mkdir(dirname(destination), {
      recursive: true,
    });
    await symlink(source, destination, 'junction');
  }
}
