import type { ClientReadableStream } from '@grpc.ts/core';
import { GrpcService } from '@grpc.ts/nestjs-client';
import {
  GrpcBidiStreamingMethod,
  GrpcClientStreamingMethod,
  GrpcServerStreamingMethod,
  GrpcUnaryMethod,
  type ServerDuplexStream,
  type ServerReadableStream,
  type ServerWritableStream,
  type TUnaryCallback,
} from '@grpc.ts/nestjs-server';
import { Controller, Get } from '@nestjs/common';

import type {
  IMessage,
  IStreamingService,
} from '../../protobufTypings/streams.interface';

interface IStreamingResults {
  unary: IMessage;
  serverStreaming: IMessage[];
  clientStreaming: IMessage;
  bidiStreaming: IMessage[];
}

const method = {
  serviceName: 'StreamingService',
  options: {
    package: 'streaming.v1',
  },
};

@Controller('/streams')
export class StreamsController {
  readonly #client: IStreamingService;

  constructor(
    @GrpcService({
      serviceName: 'StreamingService',
      packageName: 'streaming.v1',
    })
    client: IStreamingService,
  ) {
    this.#client = client;
  }

  @GrpcUnaryMethod(method)
  public echo(request: IMessage): IMessage {
    return request;
  }

  @GrpcServerStreamingMethod(method)
  public expand(call: ServerWritableStream<IMessage, IMessage>): void {
    for (const index of [1, 2]) {
      call.write({
        text: `${call.request.text}:${index}`,
      });
    }

    call.end();
  }

  @GrpcClientStreamingMethod(method)
  public collect(
    call: ServerReadableStream<IMessage, IMessage>,
    callback: TUnaryCallback<IMessage>,
  ): void {
    const messages: string[] = [];
    call.on('data', (message: IMessage) => messages.push(message.text));
    call.on('end', () => {
      callback(null, {
        text: messages.join(','),
      });
    });
  }

  @GrpcBidiStreamingMethod(method)
  public chat(call: ServerDuplexStream<IMessage, IMessage>): void {
    call.on('data', (message: IMessage) => call.write(message));
    call.on('end', () => call.end());
  }

  @Get()
  public async run(): Promise<IStreamingResults> {
    const unary = await this.#client.echo({
      text: 'hello',
    });
    const serverStreaming = await readMessages(
      this.#client.expand({
        text: 'hello',
      }),
    );
    const clientStreaming = await new Promise<IMessage>((resolve, reject) => {
      const stream = this.#client.collect((error, response) => {
        if (error || !response) {
          reject(error ?? new Error('Missing collect response'));
          return;
        }

        resolve(response);
      });
      stream.write({
        text: 'one',
      });
      stream.end({
        text: 'two',
      });
    });

    const stream = this.#client.chat();
    const responses = readMessages(stream);
    stream.write({
      text: 'one',
    });
    stream.end({
      text: 'two',
    });

    const bidiStreaming = await responses;

    return {
      unary,
      serverStreaming,
      clientStreaming,
      bidiStreaming,
    };
  }
}

function readMessages(
  stream: ClientReadableStream<IMessage>,
): Promise<IMessage[]> {
  return new Promise((resolve, reject) => {
    const messages: IMessage[] = [];
    stream.on('data', (message: IMessage) => messages.push(message));
    stream.on('end', () => resolve(messages));
    stream.on('error', reject);
  });
}
