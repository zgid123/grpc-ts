import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it, suite } from 'vitest';

const execFileAsync = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('streaming examples', () => {
  suite('when running the NestJS example', () => {
    it('serves responses from all four real gRPC handlers', async () => {
      await execFileAsync('pnpm', ['--filter', '@examples/nestjs', 'build'], {
        cwd: root,
        timeout: 30_000,
      });

      const directory = await mkdtemp(join(tmpdir(), 'grpc-examples-'));
      const env = {
        ...process.env,
      };
      env.GRPC_URL = `unix:${join(directory, 'default.sock')}`;
      env.GRPC_NAMED_URL = `unix:${join(directory, 'named.sock')}`;
      const child = spawn(process.execPath, ['dist/src/main.js'], {
        cwd: join(root, 'examples', 'nestjs'),
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const stopped = new Promise<void>((resolve) => {
        child.once('close', () => resolve());
      });
      let output = '';
      let timeout: ReturnType<typeof setTimeout> | undefined;

      try {
        const port = await new Promise<string>((resolve, reject) => {
          timeout = setTimeout(() => {
            reject(new Error(`Example startup timed out: ${output}`));
          }, 10_000);
          child.on('error', reject);
          child.once('exit', (code) => {
            reject(new Error(`Example exited (${code}): ${output}`));
          });
          child.stderr.on('data', (data: Buffer) => {
            output += data.toString();
          });
          child.stdout.on('data', (data: Buffer) => {
            output += data.toString();
            const match = /Run on (\d+)/.exec(output);

            if (match?.[1]) {
              resolve(match[1]);
            }
          });
        });

        clearTimeout(timeout);

        const response = await fetch(`http://localhost:${port}/streams`, {
          signal: AbortSignal.timeout(10_000),
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
          unary: {
            text: 'hello',
          },
          serverStreaming: [
            {
              text: 'hello:1',
            },
            {
              text: 'hello:2',
            },
          ],
          clientStreaming: {
            text: 'one,two',
          },
          bidiStreaming: [
            {
              text: 'one',
            },
            {
              text: 'two',
            },
          ],
        });
      } finally {
        clearTimeout(timeout);
        child.kill('SIGKILL');

        await stopped;
        await rm(directory, {
          recursive: true,
          force: true,
        });
      }
    }, 45_000);
  });
});
