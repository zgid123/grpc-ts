import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  src: '../proto',
  paths: ['../proto/**/*.proto'],
  external: ['google.protobuf'],
};

export default config;
