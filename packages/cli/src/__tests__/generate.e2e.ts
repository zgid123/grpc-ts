import { execFile } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { linkFormatters } from './fixtures/formatters';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const compilerPath = join(
  dirname(require.resolve('typescript/package.json')),
  'bin/tsc',
);
const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('#gen-grpc-typing', () => {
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
  suite('when the configuration cannot be loaded', () => {
    it('reports a broken configuration with a nonzero exit code', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        'throw new Error("invalid configuration");',
      );

      await expect(
        execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining('invalid configuration'),
      });
    });
  });

  suite('when an imported message is outside the selected proto files', () => {
    it('reports an unselected imported type instead of hanging or writing files', async () => {
      await writeFile(
        join(project, 'shared.proto'),
        'syntax = "proto3"; package shared; message Item {}',
      );
      await writeFile(
        join(project, 'main.proto'),
        'syntax = "proto3"; package main; import "shared.proto"; message Request { shared.Item item = 1; }',
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { paths: './main.proto', output: './generated' };`,
      );

      await expect(
        execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining('Cannot resolve type "shared.Item"'),
      });
      expect(await readdir(project)).not.toContain('generated');
    });
  });

  for (const sharedPackage of [false, true]) {
    suite(`when sharedPackage is ${sharedPackage}`, () => {
      it(`compiles cross-file message types with sharedPackage=${sharedPackage}`, async () => {
        const namespace = sharedPackage ? 'example' : 'shared';

        await writeFile(
          join(project, 'a.proto'),
          `syntax = "proto3"; package example; import "b.proto"; message Request { ${namespace}.Item item = 1; ${namespace}.Status status = 2; }`,
        );
        await writeFile(
          join(project, 'b.proto'),
          `syntax = "proto3"; package ${namespace}; message Item { string id = 1; } enum Status { UNKNOWN = 0; READY = 1; }`,
        );
        await writeFile(
          join(project, 'grpc-cli.ts'),
          `export default { paths: './*.proto', output: './generated' };`,
        );
        await execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        );

        const consumer = await readFile(
          join(project, 'generated/a.interface.ts'),
          'utf8',
        );
        const owner = await readFile(
          join(project, 'generated/b.interface.ts'),
          'utf8',
        );

        expect(consumer).toContain("from './b.interface'");
        expect(consumer).toContain('status: number');
        expect(consumer).not.toContain('export interface IItem');
        expect(owner).not.toContain('export interface IRequest');

        await execFileAsync(
          process.execPath,
          [
            compilerPath,
            '--ignoreConfig',
            '--noEmit',
            '--strict',
            '--types',
            'node',
            '--typeRoots',
            join(packageDirectory, '../../node_modules/@types'),
            join(project, 'generated/a.interface.ts'),
            join(project, 'generated/b.interface.ts'),
          ],
          {
            cwd: project,
            timeout: 10_000,
          },
        );
      });
    });
  }

  suite('when two proto files reference each other', () => {
    it('generates mutually referencing files without dependency ordering', async () => {
      await writeFile(
        join(project, 'a.proto'),
        'syntax = "proto3"; package example; import "b.proto"; message A { B child = 1; }',
      );
      await writeFile(
        join(project, 'b.proto'),
        'syntax = "proto3"; package example; import "a.proto"; message B { A parent = 1; }',
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { paths: './*.proto', output: './generated' };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 5_000,
        },
      );

      expect(
        await readFile(join(project, 'generated/a.interface.ts'), 'utf8'),
      ).toContain("from './b.interface'");
      expect(
        await readFile(join(project, 'generated/b.interface.ts'), 'utf8'),
      ).toContain("from './a.interface'");
    });
  });

  suite('when two inputs map to the same output filename', () => {
    it('rejects colliding output filenames before replacing existing content', async () => {
      await mkdir(join(project, 'other'));
      await mkdir(join(project, 'generated'));
      await writeFile(
        join(project, 'generated/message.interface.ts'),
        '// keep me',
      );
      await writeFile(
        join(project, 'other/message.proto'),
        'syntax = "proto3"; package other; message Other {}',
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { paths: ['./proto/**/*.proto', './other/*.proto'], output: './generated' };`,
      );

      await expect(
        execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining(
          'Duplicate output message.interface.ts',
        ),
      });
      expect(
        await readFile(join(project, 'generated/message.interface.ts'), 'utf8'),
      ).toBe('// keep me');
    });
  });

  suite('when the generated package already has scripts and devDependencies', () => {
    it('preserves existing scripts and devDependencies when updating the generated package', async () => {
      await mkdir(join(project, 'generated'));
      await writeFile(
        join(project, 'generated/package.json'),
        JSON.stringify({
          name: 'generated',
          scripts: {
            test: 'vitest',
          },
          devDependencies: {
            vitest: '5.0.5',
          },
        }),
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { paths: './proto/**/*.proto', monorepo: { packageName: 'generated', workspacePath: '.', compiler: { engine: 'tsdown' } } };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 5_000,
        },
      );

      const manifest = JSON.parse(
        await readFile(join(project, 'generated/package.json'), 'utf8'),
      );

      expect(manifest.scripts).toEqual({
        test: 'vitest',
        build: 'tsdown',
      });
      expect(manifest.devDependencies).toEqual({
        vitest: '5.0.5',
        tsdown: '0.23.2',
      });
    });
  });
  suite('when proto files import across root and nested directories', () => {
    it('preserves directories and resolves imports between root, sibling, and nested files', async () => {
      await mkdir(join(project, '.proto/abc'), {
        recursive: true,
      });
      await writeFile(
        join(project, '.proto/test.proto'),
        'syntax = "proto3"; package root; import "abc/test.proto"; message Root { nested.Child child = 1; }',
      );
      await writeFile(
        join(project, '.proto/abc/test.proto'),
        'syntax = "proto3"; package nested; import "../test.proto"; import "sibling.proto"; message Child { root.Root parent = 1; Sibling sibling = 2; }',
      );
      await writeFile(
        join(project, '.proto/abc/sibling.proto'),
        'syntax = "proto3"; package nested; message Sibling { string id = 1; }',
      );
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { src: './.proto', paths: './.proto/**/*.proto', output: './generated' };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 5_000,
        },
      );

      const root = await readFile(
        join(project, 'generated/test.interface.ts'),
        'utf8',
      );
      const nested = await readFile(
        join(project, 'generated/abc/test.interface.ts'),
        'utf8',
      );

      expect(root).toContain("from './abc/test.interface'");
      expect(nested).toContain("from '../test.interface'");
      expect(nested).toContain("from './sibling.interface'");

      await execFileAsync(
        process.execPath,
        [
          compilerPath,
          '--ignoreConfig',
          '--noEmit',
          '--strict',
          '--types',
          'node',
          '--typeRoots',
          join(packageDirectory, '../../node_modules/@types'),
          join(project, 'generated/test.interface.ts'),
        ],
        {
          cwd: project,
          timeout: 10_000,
        },
      );
    });
  });

  suite('when a selected proto file is outside the source directory', () => {
    it('rejects selected files outside src before writing output', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { src: './proto/other', paths: './proto/**/*.proto', output: './generated' };`,
      );

      await expect(
        execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining('is outside src'),
      });
      expect(await readdir(project)).not.toContain('generated');
    });
  });

  for (const engine of ['tsup', 'tsdown']) {
    suite(`when the compiler is ${engine} and entries are nested`, () => {
      it(`keeps nested ${engine} entries aligned with package exports`, async () => {
        await writeFile(
          join(project, 'grpc-cli.ts'),
          `export default { src: './proto', paths: './proto/**/*.proto', monorepo: { packageName: 'generated', workspacePath: '.', multiEntries: true, compiler: { engine: '${engine}' } } };`,
        );
        await execFileAsync(
          process.execPath,
          [join(packageDirectory, 'lib/run.cjs')],
          {
            cwd: project,
            timeout: 5_000,
          },
        );

        const manifest = JSON.parse(
          await readFile(join(project, 'generated/package.json'), 'utf8'),
        );
        const config = await readFile(
          join(project, `generated/${engine}.config.ts`),
          'utf8',
        );

        expect(manifest.exports['./example']).toBe(
          './dist/nested/message.interface.js',
        );
        expect(manifest.typesVersions['*'].example).toEqual([
          './dist/nested/message.interface.d.ts',
        ]);
        expect(config).toContain(
          "'nested/message.interface': 'src/nested/message.interface.ts'",
        );
        expect(
          await readFile(
            join(project, 'generated/src/nested/message.interface.ts'),
            'utf8',
          ),
        ).toContain('export interface IMessage');
      });
    });
  }

  suite('when the source barrel has a nested module', () => {
    it('uses nested paths in a single-entry source barrel', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default { src: './proto', paths: './proto/**/*.proto', monorepo: { packageName: 'generated', workspacePath: '.' } };`,
      );
      await execFileAsync(
        process.execPath,
        [join(packageDirectory, 'lib/run.cjs')],
        {
          cwd: project,
          timeout: 5_000,
        },
      );

      expect(
        await readFile(join(project, 'generated/src/index.ts'), 'utf8'),
      ).toContain("export * from './nested/message.interface'");
    });
  });
});
