import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import { format } from '../utils/formatter';
import { linkFormatters } from './fixtures/formatters';

const execFileAsync = promisify(execFile);
const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('formatter engines', () => {
  let project: string;

  beforeEach(async () => {
    project = await mkdtemp(join(tmpdir(), 'grpc-format-'));

    await linkFormatters({
      project,
      engines: ['biome', 'oxfmt', 'prettier'],
    });
  });

  afterEach(async () => {
    await rm(project, {
      recursive: true,
      force: true,
    });
  });

  for (const engine of ['biome', 'oxfmt', 'prettier'] as const) {
    const formatter = {
      engine,
    };
    const configName = {
      biome: 'biome.jsonc',
      oxfmt: '.oxfmtrc.json',
      prettier: '.prettierrc.json',
    }[engine];

    suite(`when ${engine} has no project configuration`, () => {
      it('uses the existing quote, indentation, and arrow defaults', async () => {
        const output = await format({
          content: 'export interface IMessage { name: "demo"; }\nconst f=x=>x;',
          filePath: join(project, 'generated.ts'),
          formatter,
        });

        expect(output).toContain("  name: 'demo';");
        expect(output).toContain('const f = (x) => x;');
      });
    });

    suite(`when ${engine} formats JSON without configuration`, () => {
      it('produces valid JSON with two-space indentation', async () => {
        const output = await format({
          content: '{"name":"generated","version":"1.0.0"}',
          filePath: join(project, 'package.json'),
          formatter,
        });

        expect(JSON.parse(output)).toEqual({
          name: 'generated',
          version: '1.0.0',
        });
        expect(output).toContain('\n  "name": "generated"');
      });
    });

    suite(`when ${engine} has an empty project configuration`, () => {
      it('uses the engine defaults rather than the CLI fallback style', async () => {
        await writeFile(join(project, configName), '{}');

        const output = await format({
          content: "export const name = 'demo';",
          filePath: join(project, 'generated.ts'),
          formatter,
        });

        expect(output).toContain('"demo"');
      });
    });

    suite(`when ${engine} has per-file project overrides`, () => {
      it('discovers ancestor configuration and respects the output path', async () => {
        const config =
          engine === 'biome'
            ? {
                formatter: {
                  indentStyle: 'space',
                  indentWidth: 4,
                },
                javascript: {
                  formatter: {
                    quoteStyle: 'double',
                  },
                },
                overrides: [
                  {
                    includes: ['**/special.ts'],
                    javascript: {
                      formatter: {
                        quoteStyle: 'single',
                      },
                    },
                  },
                ],
              }
            : {
                tabWidth: 4,
                singleQuote: false,
                overrides: [
                  {
                    files: ['**/special.ts'],
                    options: {
                      singleQuote: true,
                    },
                  },
                ],
              };

        await writeFile(join(project, configName), JSON.stringify(config));
        await mkdir(join(project, 'generated'));

        const regular = await format({
          content: 'export interface IMessage { name: "demo"; }',
          filePath: join(project, 'generated/regular.ts'),
          formatter,
        });
        const special = await format({
          content: 'export interface IMessage { name: "demo"; }',
          filePath: join(project, 'generated/special.ts'),
          formatter,
        });

        expect(regular).toContain('    name: "demo";');
        expect(special).toContain("    name: 'demo';");
      });
    });

    suite(`when ${engine} configuration is invalid`, () => {
      it('reports the error instead of falling back', async () => {
        await writeFile(join(project, configName), '{ broken');

        await expect(
          format({
            content: 'const value = 1;',
            filePath: join(project, 'generated.ts'),
            formatter,
          }),
        ).rejects.toThrow();
      });
    });

    suite(`when ${engine} receives invalid TypeScript`, () => {
      it('rejects the invalid generated content', async () => {
        await expect(
          format({
            content: 'export interface {',
            filePath: join(project, 'generated.ts'),
            formatter,
          }),
        ).rejects.toThrow();
      });
    });

    for (const extension of ['cjs', 'mjs']) {
      suite(`when the ${extension} CLI generates a package with ${engine}`, () => {
        it('applies project formatting to every generated file', async () => {
          const config =
            engine === 'biome'
              ? {
                  formatter: {
                    indentStyle: 'space',
                    indentWidth: 4,
                  },
                  javascript: {
                    formatter: {
                      quoteStyle: 'double',
                    },
                  },
                }
              : {
                  tabWidth: 4,
                  singleQuote: false,
                };

          await writeFile(join(project, configName), JSON.stringify(config));
          await writeFile(
            join(project, 'message.proto'),
            'syntax="proto3"; package example; message Message {string text=1;}',
          );
          await writeFile(
            join(project, 'grpc-cli.ts'),
            `export default {
              paths: ['message.proto'],
              formatter: { engine: '${engine}' },
              monorepo: {
                packageName: 'generated',
                workspacePath: '.',
                compiler: { engine: 'tsdown' },
              },
            };`,
          );
          await execFileAsync(
            process.execPath,
            [join(packageDirectory, `lib/run.${extension}`)],
            {
              cwd: project,
              timeout: 15_000,
            },
          );

          const message = await readFile(
            join(project, 'generated/src/message.interface.ts'),
            'utf8',
          );
          const barrel = await readFile(
            join(project, 'generated/src/index.ts'),
            'utf8',
          );
          const compiler = await readFile(
            join(project, 'generated/tsdown.config.ts'),
            'utf8',
          );
          const manifest = await readFile(
            join(project, 'generated/package.json'),
            'utf8',
          );
          const tsconfig = await readFile(
            join(project, 'generated/tsconfig.json'),
            'utf8',
          );

          expect(message).toContain('PACKAGE_NAME = "example"');
          expect(message).toContain('    text: string;');
          expect(barrel).toContain('from "./message.interface"');
          expect(compiler).toContain('from "tsdown/config"');
          expect(compiler).toContain('    dts: true');
          expect(manifest).toContain('\n    "name": "generated"');
          expect(tsconfig).toContain('\n    "compilerOptions":');
        }, 20_000);
      });
    }
  }

  suite('when Biome configuration extends another file', () => {
    it('loads JSONC and inherited formatting settings', async () => {
      await writeFile(
        join(project, 'base.json'),
        JSON.stringify({
          javascript: {
            formatter: {
              quoteStyle: 'single',
              semicolons: 'asNeeded',
            },
          },
        }),
      );
      await writeFile(
        join(project, 'biome.jsonc'),
        '{ // inherited project style\n "extends": ["./base.json"] }',
      );

      const output = await format({
        content: 'const name = "demo";',
        filePath: join(project, 'generated.ts'),
      });

      expect(output).toBe("const name = 'demo'\n");
    });
  });

  suite('when both project configs exist and no formatter is selected', () => {
    it('uses Biome configuration by default', async () => {
      await writeFile(
        join(project, 'biome.json'),
        JSON.stringify({
          javascript: {
            formatter: {
              quoteStyle: 'double',
              semicolons: 'asNeeded',
            },
          },
        }),
      );
      await writeFile(
        join(project, '.prettierrc.json'),
        JSON.stringify({
          singleQuote: true,
          semi: true,
        }),
      );
      await writeFile(
        join(project, 'message.proto'),
        'syntax="proto3"; package example; message Message {string text=1;}',
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        "export default { paths: ['message.proto'] };",
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 15_000,
        },
      );

      const output = await readFile(
        join(project, 'protobufTypings/message.interface.ts'),
        'utf8',
      );

      expect(output).toContain('export const PACKAGE_NAME = "example"\n');
    }, 20_000);
  });
});

describe('automatic formatter selection', () => {
  let project: string;

  beforeEach(async () => {
    project = await mkdtemp(join(tmpdir(), 'grpc-format-selection-'));

    await writeFile(
      join(project, 'biome.json'),
      JSON.stringify({
        javascript: {
          formatter: {
            quoteStyle: 'double',
            semicolons: 'asNeeded',
          },
        },
      }),
    );
    await writeFile(
      join(project, '.oxfmtrc.json'),
      JSON.stringify({
        singleQuote: true,
        semi: false,
      }),
    );
    await writeFile(
      join(project, '.prettierrc.json'),
      JSON.stringify({
        singleQuote: true,
        semi: true,
      }),
    );
  });

  afterEach(async () => {
    await rm(project, {
      recursive: true,
      force: true,
    });
  });

  const cases = [
    [['biome', 'oxfmt', 'prettier'], 'const name = "demo"\n'],
    [['biome', 'oxfmt'], 'const name = "demo"\n'],
    [['biome', 'prettier'], 'const name = "demo"\n'],
    [['oxfmt', 'prettier'], "const name = 'demo'\n"],
    [['biome'], 'const name = "demo"\n'],
    [['oxfmt'], "const name = 'demo'\n"],
    [['prettier'], "const name = 'demo';\n"],
  ] as const;

  for (const [engines, expected] of cases) {
    suite(`when the project has ${engines.join(', ')}`, () => {
      it('selects Biome, then Oxfmt, then Prettier', async () => {
        await linkFormatters({
          project,
          engines: [...engines],
        });

        const output = await format({
          content: "const name='demo';",
          filePath: join(project, 'generated.ts'),
        });

        expect(output).toBe(expected);
      });
    });
  }

  suite('when no formatter is installed in the project', () => {
    it('returns the original content without using CLI development dependencies', async () => {
      const content = "const name='demo';";
      const output = await format({
        content,
        filePath: join(project, 'generated.ts'),
      });

      expect(output).toBe(content);
    });
  });

  suite('when an installed formatter is explicitly selected', () => {
    it('honors the selection over automatic priority', async () => {
      await linkFormatters({
        project,
        engines: ['biome', 'oxfmt', 'prettier'],
      });

      const output = await format({
        content: "const name='demo';",
        filePath: join(project, 'generated.ts'),
        formatter: {
          engine: 'prettier',
        },
      });

      expect(output).toBe("const name = 'demo';\n");
    });
  });

  suite('when the explicitly selected formatter is not installed', () => {
    it('skips formatting even if another engine is available', async () => {
      await linkFormatters({
        project,
        engines: ['prettier'],
      });

      const content = "const name='demo';";
      const output = await format({
        content,
        filePath: join(project, 'generated.ts'),
        formatter: {
          engine: 'biome',
        },
      });

      expect(output).toBe(content);
    });
  });

  for (const extension of ['cjs', 'mjs']) {
    suite(`when the ${extension} CLI runs without an installed formatter`, () => {
      it('generates typings successfully without formatting', async () => {
        await writeFile(
          join(project, 'message.proto'),
          'syntax="proto3"; package example; message Message {string text=1;}',
        );
        await writeFile(
          join(project, 'grpc-cli.ts'),
          "export default { paths: ['message.proto'] };",
        );
        await execFileAsync(
          process.execPath,
          [join(packageDirectory, `lib/run.${extension}`)],
          {
            cwd: project,
            timeout: 15_000,
          },
        );

        const output = await readFile(
          join(project, 'protobufTypings/message.interface.ts'),
          'utf8',
        );

        expect(output).toContain("export const PACKAGE_NAME = 'example'");
        expect(output).toContain('export interface IMessage');
        expect(output).toContain('text: string;');
      }, 20_000);
    });
  }

  suite('when Oxfmt has a TypeScript configuration', () => {
    it('loads imported settings through the native CLI', async () => {
      await linkFormatters({
        project,
        engines: ['oxfmt'],
      });
      await rm(join(project, '.oxfmtrc.json'));
      await writeFile(
        join(project, 'settings.ts'),
        'export const semi: boolean = false;',
      );
      await writeFile(
        join(project, 'oxfmt.config.ts'),
        "import { semi } from './settings.ts'; export default { singleQuote: true, semi };",
      );

      const output = await format({
        content: "const name='demo';",
        filePath: join(project, 'generated.ts'),
      });

      expect(output).toBe("const name = 'demo'\n");
    });
  });
});
