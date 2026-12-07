import { resolve } from 'node:path';
import { cwd } from 'node:process';
import { createJiti } from 'jiti';

import type { IConfigProps, TConfigParams } from '../interface';

export async function loadConfig(): Promise<TConfigParams> {
  const path = resolve(cwd(), 'grpc-cli.ts');
  const jiti = createJiti(path);

  let data: IConfigProps = {};

  try {
    data = await jiti.import<IConfigProps>(path, {
      default: true,
    });
  } catch {
    // ignore error
  }

  return {
    paths: data.paths || [],
    monorepo: data.monorepo,
    buildDir: data.buildDir,
    formatter: data.formatter,
    output: data.output || 'protobufTypings',
    external: data.external || ['google.protobuf'],
  };
}
