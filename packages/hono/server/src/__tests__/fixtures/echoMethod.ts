import { fileURLToPath } from 'node:url';
import {
  createFileRegistry,
  type DescMethod,
  fromBinary,
  type Message,
} from '@bufbuild/protobuf';
import type { GenMessage } from '@bufbuild/protobuf/codegenv2';
import { FileDescriptorProtoSchema } from '@bufbuild/protobuf/wkt';
import { loadSync } from '@grpc/proto-loader';

import {
  ECHO,
  type IMessage,
  PACKAGE_NAME,
} from './protobufTypings/echo.interface';

export const protoPath = fileURLToPath(
  new URL('./echo.proto', import.meta.url),
);
const messageName = `${PACKAGE_NAME}.Message` as const;
const definition = loadSync(protoPath)[messageName];
const [descriptor] = Array.isArray(definition?.fileDescriptorProtos)
  ? definition.fileDescriptorProtos
  : [];

if (!descriptor) {
  throw new Error(`Missing descriptor for ${messageName}`);
}

const file = fromBinary(FileDescriptorProtoSchema, descriptor);
const service = createFileRegistry(file, () => undefined).getService(
  `${PACKAGE_NAME}.${ECHO}`,
);
type TEchoMessage = GenMessage<Message<typeof messageName> & IMessage>;

export function echoMethod<K extends DescMethod['methodKind']>(
  name: string,
  kind: K,
) {
  const method = service?.method[name];

  if (
    method?.methodKind !== kind ||
    method.input.typeName !== messageName ||
    method.output.typeName !== messageName
  ) {
    throw new Error(`Unexpected Echo method definition for ${name}`);
  }

  return method as DescMethod & {
    methodKind: K;
    input: TEchoMessage;
    output: TEchoMessage;
  };
}
