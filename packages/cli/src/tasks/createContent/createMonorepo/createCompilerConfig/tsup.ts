import type { Options as TsupOptions } from 'tsup';

interface ICreateTsupConfigParams {
  entry: string[] | Record<string, string>;
  buildDir: string;
  options?: TsupOptions;
}

export function createTsupConfig({
  entry,
  buildDir,
  options,
}: ICreateTsupConfigParams): string {
  const config = {
    dts: true,
    clean: true,
    outDir: buildDir,
    splitting: false,
    ...options,
    entry,
  } satisfies TsupOptions;

  return `
    import { defineConfig } from 'tsup';

    export default defineConfig(${JSON.stringify(config)});
  `;
}
