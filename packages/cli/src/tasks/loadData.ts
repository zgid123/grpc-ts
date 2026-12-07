import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { glob } from 'glob';
import protobuf from 'protobufjs';

import type { IProtoDataProps, TConfigParams } from '../interface';
import { wrapArray } from '../utils/arrayUtils';
import { parse } from '../utils/parsers';

export async function loadData(
  config: TConfigParams,
): Promise<IProtoDataProps[]> {
  const filePaths = await glob(wrapArray(config.paths));

  if (!filePaths.length) {
    return [];
  }

  const root = await protobuf.load(
    filePaths.map((filePath) => resolve(filePath)),
  );

  root.resolveAll();

  const result: IProtoDataProps[] = [];

  for (const filePath of filePaths.sort()) {
    const absolutePath = resolve(filePath);
    const source = await readFile(absolutePath, 'utf8');

    const ownRoot = protobuf.parse(source).root;
    const namespaces = parse(ownRoot.toJSON().nested ?? {}, config);

    for (const [packageName, data] of namespaces) {
      if (
        !data.messages.length &&
        !data.enums.length &&
        !data.services.length
      ) {
        continue;
      }

      for (const [name, fields] of data.messages) {
        const message = root.lookupType(
          [packageName, name].filter(Boolean).join('.'),
        );

        for (const field of fields) {
          const resolvedType = message.fields[field.name]?.resolvedType;

          if (resolvedType) {
            field.type = resolvedType.fullName.slice(1);
          }
        }
      }

      for (const [name, methods] of data.services) {
        const service = root.lookupService(
          [packageName, name].filter(Boolean).join('.'),
        );

        for (const method of methods) {
          const resolvedMethod = service.methods[method.name];
          method.requestType =
            resolvedMethod?.resolvedRequestType?.fullName.slice(1) ??
            method.requestType;
          method.responseType =
            resolvedMethod?.resolvedResponseType?.fullName.slice(1) ??
            method.responseType;
        }
      }

      result.push({
        filePath: absolutePath,
        packageName,
        data,
      });
    }
  }

  return result;
}
