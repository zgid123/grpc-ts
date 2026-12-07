import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { dirname, join } from 'node:path';

interface IRunFormatterParams {
  content: string;
  filePath: string;
  engine: string;
  args: string[];
}

interface IFindFormatterConfigParams {
  filePath: string;
  names: string[];
}

export function runFormatter({
  content,
  filePath,
  engine,
  args,
}: IRunFormatterParams): Promise<string> {
  return new Promise<string>((resolveOutput, reject) => {
    const child = execFile(
      process.execPath,
      args,
      {
        cwd: dirname(filePath),
        encoding: 'utf8',
        maxBuffer: 16 * 1_024 * 1_024,
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(
            new Error(`${engine} failed to format ${filePath}:\n${stderr}`, {
              cause: error,
            }),
          );
          return;
        }

        resolveOutput(stdout);
      },
    );

    child.stdin?.on('error', reject);
    child.stdin?.end(content);
  });
}

export async function findFormatterConfig({
  filePath,
  names,
}: IFindFormatterConfigParams): Promise<string | undefined> {
  let directory = dirname(filePath);

  while (true) {
    for (const name of names) {
      const candidate = join(directory, name);

      try {
        await access(candidate);

        return candidate;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw error;
        }
      }
    }

    const parent = dirname(directory);

    if (parent === directory) {
      return undefined;
    }

    directory = parent;
  }
}
