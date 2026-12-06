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

const execFileAsync = promisify(execFile);
const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('CLI compatibility with the committed generator', () => {
  let project: string;

  beforeEach(async () => {
    project = await mkdtemp(join(tmpdir(), 'grpc-cli-'));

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

  suite('when generating a monorepo package with multiple entries', () => {
    it('preserves the committed dist export paths and compiler entry array', async () => {
      await writeFile(
        join(project, 'grpc-cli.ts'),
        `export default {
          paths: ['./proto/**/*.proto'],
          external: [],
          monorepo: {
            packageName: 'generated',
            workspacePath: '.',
            multiEntries: true,
            compiler: { engine: 'tsup' },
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
        join(project, 'generated/tsup.config.ts'),
        'utf8',
      );

      expect(manifest).toMatchObject({
        exports: {
          './example': './dist/message.interface.js',
        },
        typesVersions: {
          '*': {
            example: ['./dist/message.interface.d.ts'],
          },
        },
        devDependencies: {
          tsup: '8.0.2',
        },
      });
      expect(compiler).toMatch(/entry: \[\s*["']src\/message.interface.ts["']/);
      expect(compiler).toMatch(/outDir: ["']lib["']/);
    }, 20_000);
  });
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
      expect(await readdir(project)).toEqual(['proto']);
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
    it('exports the existing source barrel paths', async () => {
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
        main: './generated/src/index.ts',
        types: './generated/src/index.ts',
      });
      expect(barrel).toContain("export * from './message.interface'");
    }, 20_000);
  });
});
