#!/usr/bin/env node
import { createContent } from './tasks/createContent';
import { loadData } from './tasks/loadData';
import { topologicalGroup } from './tasks/topologicalGroup';
import { loadConfig } from './utils/configuration';

async function generate(): Promise<void> {
  const config = await loadConfig();
  const protoData = await loadData(config);

  const groupedProtoData = topologicalGroup(protoData);

  await createContent(groupedProtoData, config);
}

generate();
