import type { UserConfig as TsdownOptions } from 'tsdown';

interface ICreateTsdownConfigParams {
  entry: string[] | Record<string, string>;
  buildDir: string;
  options?: TsdownOptions;
}

export function createTsdownConfig({
  entry,
  buildDir,
  options,
}: ICreateTsdownConfigParams): string {
  const config = {
    dts: true,
    clean: true,
    outDir: buildDir,
    format: ['cjs'],
    fixedExtension: false,
    ...options,
    entry,
  } satisfies TsdownOptions;

  return `
    import { defineConfig } from 'tsdown/config';

    export default defineConfig(${JSON.stringify(config)});
  `;
}
