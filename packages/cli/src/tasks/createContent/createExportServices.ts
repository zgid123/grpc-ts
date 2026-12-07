import type { IProtoDataProps, TNamespaceService } from '../../interface';
import { capitalize, toSnakeCase } from '../../utils/stringUtils';
import type { ICachedTypesProps, TDependentTypes } from './interface';
import { makeMessageInterface } from './utils';

interface ICreateExportServicesParams {
  services: TNamespaceService[];
  cachedTypes: ICachedTypesProps;
  ownedMessages: IProtoDataProps['ownedMessages'];
}

export function createExportServices({
  services,
  cachedTypes,
  ownedMessages,
}: ICreateExportServicesParams): [string, boolean, TDependentTypes, string[]] {
  const dependentTypes: TDependentTypes = {};
  const streamImports = new Set<string>();
  let hasBanType = false;

  const fileContent = services.reduce((content, service) => {
    const [serviceName, methods] = service;

    const methodsAsString = methods.reduce(
      (
        result,
        { name, requestType, responseType, requestStream, responseStream },
      ) => {
        const [tsType, packageName, packageMessage] = lookupType(
          requestType,
          cachedTypes,
          ownedMessages,
        );
        const [resolvedResponse, responsePackage, responseMessage] = lookupType(
          responseType,
          cachedTypes,
          ownedMessages,
        );
        const response =
          resolvedResponse === 'unknown'
            ? `I${responseType}`
            : resolvedResponse;
        let signatures = [
          `(params: ${tsType}, metadata?: Metadata): Promise<${response}>;`,
        ];

        if (requestStream || responseStream) {
          streamImports.add('CallOptions');

          if (requestStream && responseStream) {
            streamImports.add('ClientDuplexStream');
            const stream = `ClientDuplexStream<${tsType}, ${response}>`;
            signatures = [
              `(options?: CallOptions): ${stream};`,
              `(metadata: Metadata, options?: CallOptions): ${stream};`,
            ];
          } else if (requestStream) {
            streamImports.add('ClientWritableStream');
            streamImports.add('ServiceError');
            const stream = `ClientWritableStream<${tsType}>`;
            const callback = `callback: (error: ServiceError | null, response?: ${response}) => void`;
            signatures = [
              `(${callback}): ${stream};`,
              `(metadataOrOptions: Metadata | CallOptions, ${callback}): ${stream};`,
              `(metadata: Metadata, options: CallOptions, ${callback}): ${stream};`,
            ];
          } else {
            streamImports.add('ClientReadableStream');
            const stream = `ClientReadableStream<${response}>`;
            signatures = [
              `(request: ${tsType}, options?: CallOptions): ${stream};`,
              `(request: ${tsType}, metadata: Metadata, options?: CallOptions): ${stream};`,
            ];
          }
        }

        if (tsType === '{}' || response === '{}') {
          hasBanType = true;
        }

        for (const [pkg, message] of [
          [packageName, packageMessage],
          [responsePackage, responseMessage],
        ]) {
          if (pkg && message) {
            dependentTypes[pkg] ||= [];
            if (!dependentTypes[pkg].includes(message)) {
              dependentTypes[pkg].push(message);
            }
          }
        }

        const alias = name.charAt(0).toLowerCase() + name.slice(1);
        for (const signature of signatures) {
          result += `${name}${signature}\n`;
          if (alias !== name) {
            result += `${alias}${signature}\n`;
          }
        }

        return result;
      },
      '',
    );

    content += `
      export const ${toSnakeCase(serviceName).toUpperCase()} = '${serviceName}';

      export interface I${serviceName} extends ServiceClient {
        ${methodsAsString}
      }
    `;

    return content;
  }, '');

  return [fileContent, hasBanType, dependentTypes, [...streamImports]];
}

function lookupType(
  requestType: string,
  cachedTypes: ICachedTypesProps,
  ownedMessages: IProtoDataProps['ownedMessages'],
): [string] | [string, string, string] {
  if (ownedMessages[requestType]) {
    return [`I${capitalize(requestType)}`];
  }

  if (requestType === 'google.protobuf.Empty') {
    return ['{}'];
  }

  if (cachedTypes[requestType]) {
    const { messageName, packageName } = cachedTypes[requestType];

    return [
      makeMessageInterface({
        packageName,
        messageName,
      }),
      packageName,
      messageName,
    ];
  }

  return ['unknown'];
}
