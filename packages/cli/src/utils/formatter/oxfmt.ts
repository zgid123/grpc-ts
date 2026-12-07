import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { findFormatterConfig, runFormatter } from './utils';

interface IFormatOxfmtParams {
  content: string;
  filePath: string;
  modulePath: string;
}

export async function formatOxfmt({
  content,
  filePath,
  modulePath,
}: IFormatOxfmtParams): Promise<string> {
  const configPath = await findFormatterConfig({
    filePath,
    names: [
      '.oxfmtrc.json',
      '.oxfmtrc.jsonc',
      'oxfmt.config.ts',
      'oxfmt.config.mts',
    ],
  });

  if (configPath) {
    const manifest = createRequire(modulePath).resolve('oxfmt/package.json');

    return runFormatter({
      content,
      filePath,
      engine: 'Oxfmt',
      args: [
        join(dirname(manifest), 'bin/oxfmt'),
        '--stdin-filepath',
        filePath,
      ],
    });
  }

  const oxfmt: typeof import('oxfmt') = await import(
    pathToFileURL(modulePath).href
  );
  const result = await oxfmt.format(filePath, content, {
    singleQuote: true,
    jsxSingleQuote: true,
    trailingComma: 'all',
    arrowParens: 'always',
    printWidth: 80,
    tabWidth: 2,
    useTabs: false,
    semi: true,
    sortPackageJson: false,
  });

  if (result.errors.length) {
    const messages = result.errors.map((error) => error.message).join('\n');

    throw new Error(`Oxfmt failed to format ${filePath}:\n${messages}`);
  }

  return result.code;
}
