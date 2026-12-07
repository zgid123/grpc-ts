import type { TNamespaceService } from '../../interface';
import { toSnakeCase } from '../../utils/stringUtils';
import type { ITypeImport, TSymbolIndex } from './interface';
import { resolveType } from './resolveType';

interface ICreateExportServicesParams {
  filePath: string;
  packageName: string;
  services: TNamespaceService[];
  symbols: TSymbolIndex;
  external: string[];
}

interface IServiceOutput {
  content: string;
  hasBanType: boolean;
  hasGrpcTimestamp: boolean;
  imports: ITypeImport[];
  streamImports: string[];
}

export function createExportServices({
  filePath,
  packageName,
  services,
  symbols,
  external,
}: ICreateExportServicesParams): IServiceOutput {
  const imports: ITypeImport[] = [];
  const streamImports = new Set<string>();
  let hasBanType = false;
  let hasGrpcTimestamp = false;

  const fileContent = services.reduce((content, service) => {
    const [serviceName, methods] = service;

    const methodsAsString = methods.reduce(
      (
        result,
        { name, requestType, responseType, requestStream, responseStream },
      ) => {
        const request = resolveType({
          type: requestType,
          filePath,
          packageName,
          symbols,
          external,
        });
        const resultType = resolveType({
          type: responseType,
          filePath,
          packageName,
          symbols,
          external,
        });
        const tsType = request.type;
        const response = resultType.type;
        hasGrpcTimestamp ||= request.timestamp || resultType.timestamp;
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

        hasBanType ||= request.empty || resultType.empty;

        for (const resolved of [request, resultType]) {
          if (resolved.dependency) {
            imports.push(resolved.dependency);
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

  return {
    content: fileContent,
    hasBanType,
    hasGrpcTimestamp,
    imports,
    streamImports: [...streamImports],
  };
}
