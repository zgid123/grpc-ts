import type { IConfigProps } from '@grpc.ts/cli';

export default {
  paths: ['./src/__tests__/fixtures/echo.proto'],
  output: './src/__tests__/fixtures/protobufTypings',
} satisfies IConfigProps;
