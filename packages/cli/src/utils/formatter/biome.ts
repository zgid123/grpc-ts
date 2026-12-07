import { resolve } from 'node:path';

import { findFormatterConfig, runFormatter } from './utils';

interface IFormatBiomeParams {
  content: string;
  filePath: string;
  binary: string;
}

export async function formatBiome({
  content,
  filePath,
  binary,
}: IFormatBiomeParams): Promise<string> {
  const configPath = process.env.BIOME_CONFIG_PATH
    ? resolve(process.env.BIOME_CONFIG_PATH)
    : await findFormatterConfig({
        filePath,
        names: ['biome.json', 'biome.jsonc'],
      });

  const args = [binary, 'format', `--stdin-file-path=${filePath}`];

  if (configPath) {
    args.push(`--config-path=${configPath}`);
  } else {
    args.push(
      '--indent-style=space',
      '--indent-width=2',
      '--line-width=80',
      '--line-ending=lf',
      '--javascript-formatter-quote-style=single',
      '--jsx-quote-style=single',
      '--trailing-commas=all',
      '--arrow-parentheses=always',
      '--semicolons=always',
      '--bracket-spacing=true',
      '--json-formatter-trailing-commas=none',
    );
  }

  return runFormatter({
    content,
    filePath,
    engine: 'Biome',
    args,
  });
}
