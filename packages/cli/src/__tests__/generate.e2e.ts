import { execFile } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import { linkFormatters } from './fixtures/formatters';

const execFileAsync = promisify(execFile);
const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('CLI compatibility with the committed generator', () => {
  let project: string;

  beforeEach(async () => {
    project = await mkdtemp(join(tmpdir(), 'grpc-cli-'));

    await linkFormatters({
      project: project,
      engines: ['biome'],
    });

    await mkdir(join(project, 'proto/nested'), {
      recursive: true,
    });
    await writeFile(
      join(project, 'proto/nested/message.proto'),
      'syntax = "proto3"; package example; message Message { string text = 1; }',
    );
  });

  afterEach(async () => {
    await rm(project, {
      recursive: true,
      force: true,
    });
  });

  for (const extension of ['cjs', 'mjs']) {
    for (const moduleType of ['commonjs', 'module']) {
      suite(`when the ${extension} executable loads a typed config in a ${moduleType} project`, () => {
        it('resolves TypeScript imports relative to the configuration', async () => {
          await writeFile(
            join(project, 'package.json'),
            JSON.stringify({
              type: moduleType,
            }),
          );
          await writeFile(
            join(project, 'settings.ts'),
            `export interface ISettings {
              paths: string[];
              output: string;
            }

            export const settings: ISettings = {
              paths: ['./proto/**/*.proto'],
              output: './from-config-import',
            };`,
          );
          await writeFile(
            join(project, 'grpc-cli.ts'),
            `import { settings } from './settings';
            import type { ISettings } from './settings';

            const config: ISettings = settings;
            export default config;`,
          );
          await execFileAsync(
            process.execPath,
            [join(packageDirectory, `lib/run.${extension}`)],
            {
              cwd: project,
              timeout: 15_000,
            },
          );

          const content = await readFile(
            join(project, 'from-config-import/message.interface.ts'),
            'utf8',
          );

          expect(content).toContain('export interface IMessage');
          expect(content).toContain('text: string');
        }, 20_000);
      });
    }

    suite(`when the ${extension} executable matches nested proto files`, () => {
      it('keeps the committed flat output layout and message types', async () => {
        await writeFile(
          join(project, 'grpc-cli.ts'),
          `export default {
            paths: ['./proto/**/*.proto'],
            output: './generated',
            external: [],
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

        expect(await readdir(join(project, 'generated'))).toEqual([
          'message.interface.ts',
        ]);

        const content = await readFile(
          join(project, 'generated/message.interface.ts'),
          'utf8',
        );

        expect(content).toContain('export interface IMessage');
        expect(content).toContain('text: string');
        expect(content).not.toContain('import');
      }, 20_000);
    });
  }

  for (const engine of ['tsup', 'tsdown']) {
    for (const multiEntries of [false, true]) {
      for (const outDir of ['dist', 'custom']) {
        suite(`when generating ${engine} with multiEntries=${multiEntries} into ${outDir}`, () => {
          it('aligns compiler entries, build scripts, and package paths', async () => {
            await writeFile(
              join(project, 'grpc-cli.ts'),
              `export default {
                paths: ['./proto/**/*.proto'],
                buildDir: 'build',
                monorepo: {
                  packageName: 'generated',
                  workspacePath: '.',
                  multiEntries: ${multiEntries},
                  compiler: {
                    engine: '${engine}',
                    options: { outDir: '${outDir}' },
                  },
                },
              };`,
            );
            await execFileAsync(
              process.execPath,
              [join(packageDirectory, 'lib/run.cjs')],
              {
                cwd: project,
                timeout: 15_000,
              },
            );

            const manifest = JSON.parse(
              await readFile(join(project, 'generated/package.json'), 'utf8'),
            );
            const compiler = await readFile(
              join(project, `generated/${engine}.config.ts`),
              'utf8',
            );
            const filename = multiEntries ? 'message.interface' : 'index';

            expect(manifest.scripts.build).toBe(engine);
            expect(manifest.devDependencies).toEqual({
              [engine]: engine === 'tsup' ? '8.3.6' : '0.23.2',
            });
            expect(compiler).toContain(`'src/${filename}.ts'`);
            expect(compiler).toContain(`outDir: '${outDir}'`);

            if (multiEntries) {
              expect(manifest.exports['./example']).toBe(
                `./${outDir}/message.interface.js`,
              );
              expect(manifest.typesVersions['*'].example).toEqual([
                `./${outDir}/message.interface.d.ts`,
              ]);
            } else {
              expect(manifest.main).toBe(`./${outDir}/index.js`);
              expect(manifest.types).toBe(`./${outDir}/index.d.ts`);
            }

            if (engine === 'tsdown') {
              expect(compiler).toContain("from 'tsdown/config'");
              expect(compiler).toContain("format: ['cjs']");
              expect(compiler).toContain('fixedExtension: false');
            }
          }, 20_000);
        });
      }
    }
  }

  suite('when the configuration file is missing', () => {
    it('uses empty paths and creates no generated output', async () => {
      const { stdout } = await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 15_000,
        },
      );

      expect(stdout).not.toContain('Created');
      expect(await readdir(project)).toEqual(['node_modules', 'proto']);
    }, 20_000);
  });

  suite('when output and external options are omitted', () => {
    it('uses the default output directory', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default {
        paths: ['./proto/**/*.proto'],
      };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.mjs')],
        {
          cwd: project,
          timeout: 15_000,
        },
      );

      expect(await readdir(join(project, 'protobufTypings'))).toEqual([
        'message.interface.ts',
      ]);
    }, 20_000);
  });

  suite('when generating a single-entry package without a compiler', () => {
    it('exports package-relative source barrel paths', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default {
        paths: ['./proto/**/*.proto'],
        monorepo: {
          packageName: 'generated',
          workspacePath: '.',
        },
      };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 15_000,
        },
      );

      const manifest = JSON.parse(
        await readFile(join(project, 'generated/package.json'), 'utf8'),
      );
      const barrel = await readFile(
        join(project, 'generated/src/index.ts'),
        'utf8',
      );

      expect(manifest).toMatchObject({
        main: './src/index.ts',
        types: './src/index.ts',
      });
      expect(barrel).toContain("export * from './message.interface'");
    }, 20_000);
  });
});
