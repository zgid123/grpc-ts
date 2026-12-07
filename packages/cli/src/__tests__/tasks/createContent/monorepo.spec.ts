import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, suite } from 'vitest';

import {
  createCompilerConfig,
  createMonorepoRootDirPath,
  createMonorepoStructure,
} from '../../../tasks/createContent/createMonorepo';
import { linkFormatters } from '../../fixtures/formatters';

describe('generated monorepo files', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'grpc-monorepo-'));

    await linkFormatters({
      project: directory,
      engines: ['biome'],
    });
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  suite('when the workspace has no package yet', () => {
    it('creates the source directory, manifest, and TypeScript config', async () => {
      const config = {
        packageName: 'generated',
        workspacePath: directory,
      };
      const destination = await createMonorepoStructure({
        config,
      });

      expect(destination).toBe(createMonorepoRootDirPath(config));
      expect(destination).toBe(join(directory, 'generated'));
      expect(
        JSON.parse(await readFile(join(destination, 'package.json'), 'utf8')),
      ).toEqual({
        name: 'generated',
        version: '0.0.1',
        license: 'MIT',
      });
      expect(
        JSON.parse(await readFile(join(destination, 'tsconfig.json'), 'utf8')),
      ).toMatchObject({
        compilerOptions: {
          declaration: true,
          outDir: 'lib',
          strict: true,
        },
        include: ['src'],
        exclude: ['lib', 'node_modules'],
      });
    });
  });

  suite('when package and TypeScript configuration files already exist', () => {
    it('preserves their exact contents', async () => {
      const destination = join(directory, 'generated');
      const manifest = '{"name":"custom","version":"9.0.0"}\n';
      const tsconfig = '{"compilerOptions":{"strict":false}}\n';

      await mkdir(destination);
      await writeFile(join(destination, 'package.json'), manifest);
      await writeFile(join(destination, 'tsconfig.json'), tsconfig);
      await createMonorepoStructure({
        config: {
          packageName: 'generated',
          workspacePath: directory,
        },
      });

      expect(await readFile(join(destination, 'package.json'), 'utf8')).toBe(
        manifest,
      );
      expect(await readFile(join(destination, 'tsconfig.json'), 'utf8')).toBe(
        tsconfig,
      );
    });
  });

  for (const engine of ['tsup', 'tsdown'] as const) {
    suite(`when ${engine} options override the single-entry defaults`, () => {
      it('writes the custom options and generated entry before resolving', async () => {
        await mkdir(join(directory, 'generated'));
        await createCompilerConfig({
          config: {
            packageName: 'generated',
            workspacePath: directory,
            compiler: {
              engine,
              options: {
                entry: ['ignored.ts'],
                outDir: 'custom',
                dts: false,
              },
            },
          },
        });

        const content = await readFile(
          join(directory, `generated/${engine}.config.ts`),
          'utf8',
        );

        expect(content).toContain("entry: ['src/index.ts']");
        expect(content).not.toContain('ignored.ts');
        expect(content).toContain("outDir: 'custom'");
        expect(content).toContain('dts: false');
        expect(content).toContain('clean: true');
      });
    });

    suite(`when ${engine} uses the default output directory`, () => {
      it('writes builds to dist', async () => {
        await mkdir(join(directory, 'generated'));
        await createCompilerConfig({
          config: {
            packageName: 'generated',
            workspacePath: directory,
            compiler: {
              engine,
            },
          },
        });

        const content = await readFile(
          join(directory, `generated/${engine}.config.ts`),
          'utf8',
        );

        expect(content).toContain("outDir: 'dist'");
      });
    });
  }

  suite('when no compiler is configured', () => {
    it('does not create a compiler configuration', async () => {
      await createCompilerConfig({
        config: {
          packageName: 'generated',
          workspacePath: directory,
        },
      });
      await expect(
        readFile(join(directory, 'generated/tsup.config.ts')),
      ).rejects.toMatchObject({
        code: 'ENOENT',
      });
    });
  });
});
