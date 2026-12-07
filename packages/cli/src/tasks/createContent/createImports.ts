import { mergeObj } from '../../utils/objectUtils';
import { combine } from '../../utils/stringUtils';
import type { ICachedPackageOutputsProps, TDependentTypes } from './interface';
import { makeMessageInterface } from './utils';

interface ICreateImportsParams {
  streamImports?: string[];
  hasBanType: boolean;
  hasService: boolean;
  hasUnaryMethod?: boolean;
  hasGrpcTimestamp: boolean;
  messageDependentTypes: TDependentTypes;
  serviceDependentTypes: TDependentTypes;
  cachedPackageOutputs: ICachedPackageOutputsProps;
}

export function createImports({
  streamImports = [],
  hasBanType,
  hasService,
  hasUnaryMethod = hasService,
  hasGrpcTimestamp,
  cachedPackageOutputs,
  messageDependentTypes,
  serviceDependentTypes,
}: ICreateImportsParams) {
  if (!hasService && !hasGrpcTimestamp && !hasService) {
    return '';
  }

  const corePackage = '@grpc.ts/core';
  const dependentTypes = mergeObj(messageDependentTypes, serviceDependentTypes);

  return combine(
    {
      joinWith: '\n',
    },
    hasBanType ? '/* eslint-disable @typescript-eslint/ban-types */' : '',
    combine(
      'import type {',
      combine(
        {
          joinWith: ', ',
        },
        hasUnaryMethod || streamImports.length ? 'Metadata' : '',
        hasGrpcTimestamp ? 'GrpcTimestamp' : '',
        hasService ? 'ServiceClient' : '',
        ...streamImports,
      ),
      '} from',
      `'${corePackage}'`,
    ),
    '\n',
    createImportDependentTypes(dependentTypes, cachedPackageOutputs),
  );
}

function createImportDependentTypes(
  dependentTypes: TDependentTypes,
  cachedPackageOutputs: ICachedPackageOutputsProps,
): string {
  return Object.entries(dependentTypes).reduce(
    (content, [packageName, types]) => {
      const output = (cachedPackageOutputs[packageName] as string).replace(
        '.ts',
        '',
      );

      content += combine(
        'import type {',
        [...new Set(types)].reduce((result, type) => {
          const alias = makeMessageInterface({
            packageName,
            messageName: type,
          });

          result += combine(`I${type}`, 'as', alias);
          result += ', ';

          return result;
        }, ''),
        '} from',
        `'./${output}';`,
      );

      return content;
    },
    '',
  );
}
