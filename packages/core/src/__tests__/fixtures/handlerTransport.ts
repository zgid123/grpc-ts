import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createClient,
  createServer,
  type IGrpcClientWrapperProps,
  type IServerWrapperProps,
  type Metadata,
  type ServiceClient,
  type ServiceError,
} from '../../index';

interface IMessage {
  text: string;
}

interface IEcho extends ServiceClient {
  send(request: IMessage, metadata: Metadata): Promise<IMessage>;
  watch(request: IMessage): ClientReadableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, value?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
}

interface IHandlerScenario {
  run(server: IServerWrapperProps, client: IEcho): Promise<void>;
}

export async function withHandlerTransport({
  run,
}: IHandlerScenario): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'handler-'));
  const protoPath = join(directory, 'echo.proto');
  const options = {
    url: `unix:${join(directory, 'rpc.sock')}`,
    package: {
      protoPath,
    },
  };
  let server: IServerWrapperProps | undefined;
  let client: IGrpcClientWrapperProps | undefined;

  try {
    await writeFile(
      protoPath,
      `syntax = "proto3";
      message Message { string text = 1; }
      service Echo {
        rpc Send(Message) returns (Message);
        rpc Watch(Message) returns (stream Message);
        rpc Upload(stream Message) returns (Message);
        rpc Chat(stream Message) returns (stream Message);
      }`,
    );
    server = await createServer(options);
    client = await createClient(options);

    const service = client.getService<IEcho>('Echo');

    if (!service) {
      throw new Error('Echo service missing from test proto');
    }

    await run(server, service);
  } finally {
    client?.close();
    server?.server.forceShutdown();

    await rm(directory, {
      recursive: true,
      force: true,
    });
  }
}
