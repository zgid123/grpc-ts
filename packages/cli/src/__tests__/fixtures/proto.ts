import type { INamespaceDataProps, IProtoDataProps } from '../../interface';

interface IProtoFixtureParams {
  packageName: string;
  dependencies?: string[];
}

export function namespaceData(): INamespaceDataProps {
  return {
    enums: [],
    messages: [],
    services: [],
  };
}

export function protoData({
  packageName,
  dependencies = [],
}: IProtoFixtureParams): IProtoDataProps {
  return {
    filePath: `${packageName || 'root'}.proto`,
    packageName,
    noDependency: dependencies.length === 0,
    data: namespaceData(),
    ownedMessages: {},
    dependencies: Object.fromEntries(
      dependencies.map((name) => {
        return [name, namespaceData()];
      }),
    ),
  };
}
