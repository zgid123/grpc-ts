#!/usr/bin/env node
import { createContent } from './tasks/createContent';
import { loadData } from './tasks/loadData';
import { loadConfig } from './utils/configuration';

async function generate(): Promise<void> {
  const config = await loadConfig();
  const protoData = await loadData(config);

  await createContent({
    protoData,
    config,
  });
}

generate().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
