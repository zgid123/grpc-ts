import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

import type { IFormatterConfigProps } from '../../interface';
import { formatBiome } from './biome';
import { formatOxfmt } from './oxfmt';
import { formatPrettier } from './prettier';

interface IFormatParams {
  content: string;
  filePath: string;
  formatter?: IFormatterConfigProps;
}

const formatterPackages = {
  biome: '@biomejs/biome/bin/biome',
  prettier: 'prettier',
  oxfmt: 'oxfmt',
};

export async function format({
  content,
  filePath,
  formatter,
}: IFormatParams): Promise<string> {
  const absolutePath = resolve(filePath);
  const engines: IFormatterConfigProps['engine'][] = formatter
    ? [formatter.engine]
    : ['biome', 'oxfmt', 'prettier'];

  for (const engine of engines) {
    const specifier = formatterPackages[engine];

    if (!specifier) {
      throw new Error(`Unsupported formatter engine: ${engine}`);
    }

    const modulePath = resolveFormatter(specifier, absolutePath);

    if (!modulePath) {
      continue;
    }

    switch (engine) {
      case 'biome': {
        return formatBiome({
          content,
          filePath: absolutePath,
          binary: modulePath,
        });
      }
      case 'prettier': {
        return formatPrettier({
          content,
          filePath: absolutePath,
          modulePath,
        });
      }
      case 'oxfmt': {
        return formatOxfmt({
          content,
          filePath: absolutePath,
          modulePath,
        });
      }
    }
  }

  return content;
}

function resolveFormatter(
  specifier: string,
  filePath: string,
): string | undefined {
  const packageName = specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : (specifier.split('/')[0] as string);
  let directory = dirname(filePath);

  while (true) {
    if (existsSync(join(directory, 'node_modules', packageName))) {
      return createRequire(join(directory, 'package.json')).resolve(specifier);
    }

    const parent = dirname(directory);

    if (parent === directory) {
      return undefined;
    }

    directory = parent;
  }
}
