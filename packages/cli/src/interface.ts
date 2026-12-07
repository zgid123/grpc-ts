import type { IEnum } from 'protobufjs';
import type { UserConfig as TsdownOptions } from 'tsdown';
import type { Options as TsupOptions } from 'tsup';

interface ITsupConfigProps {
  engine: 'tsup';
  options?: TsupOptions;
}

interface ITsdownConfigProps {
  engine: 'tsdown';
  options?: TsdownOptions;
}

export interface IFormatterConfigProps {
  engine: 'prettier' | 'biome' | 'oxfmt';
}

export interface IMonorepoOutputProps {
  packageName: string;
  workspacePath: string;
  multiEntries?: boolean;
  compiler?: ITsupConfigProps | ITsdownConfigProps;
}

export interface IConfigProps {
  output?: string;
  buildDir?: string;
  external?: string[];
  paths?: string | string[];
  monorepo?: IMonorepoOutputProps;
  formatter?: IFormatterConfigProps;
}

export interface IMessageProps {
  name: string;
  type: string;
  rule?: 'repeated';
  optional: boolean;
}

export type TNamespaceMessage = [string, IMessageProps[]];

export interface IServiceProps {
  name: string;
  requestType: string;
  responseType: string;
  requestStream?: boolean;
  responseStream?: boolean;
}

export type TNamespaceService = [string, IServiceProps[]];

export type TEnum = IEnum['values'];

export type TNamespaceEnum = [string, TEnum[]];

export interface INamespaceDataProps {
  enums: TNamespaceEnum[];
  messages: TNamespaceMessage[];
  services: TNamespaceService[];
}

export type TParseNamespaceReturn = [string, INamespaceDataProps];

export type TConfigParams = Omit<
  Required<IConfigProps>,
  'monorepo' | 'buildDir' | 'formatter'
> &
  Pick<IConfigProps, 'monorepo' | 'buildDir' | 'formatter'>;

export interface IProtoDataProps {
  filePath: string;
  packageName: string;
  noDependency: boolean;
  data: INamespaceDataProps;
  ownedMessages: Record<string, TNamespaceMessage>;
  dependencies: Record<string, INamespaceDataProps>;
}
