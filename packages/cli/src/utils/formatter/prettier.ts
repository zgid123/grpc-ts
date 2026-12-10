import { pathToFileURL } from 'node:url';

interface IFormatPrettierParams {
  content: string;
  filePath: string;
  modulePath: string;
}

export async function formatPrettier({
  content,
  filePath,
  modulePath,
}: IFormatPrettierParams): Promise<string> {
  const { default: prettier } = (await import(
    pathToFileURL(modulePath).href
  )) as { default: typeof import('prettier') };
  const config = await prettier.resolveConfig(filePath, {
    editorconfig: true,
  });

  return prettier.format(content, {
    ...(config ?? {
      singleQuote: true,
      trailingComma: 'all',
      jsxSingleQuote: true,
      arrowParens: 'always',
    }),
    filepath: filePath,
  });
}
