import type { IGrpcServiceProps } from './interface';

export function normalizePattern({
  serviceName,
  clientName = '',
  packageName = '',
}: IGrpcServiceProps): string {
  return `grpc:${JSON.stringify([clientName, packageName, serviceName])}`;
}
