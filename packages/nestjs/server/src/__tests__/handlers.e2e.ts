import 'reflect-metadata';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import {
  type ClientDuplexStream,
  type ClientReadableStream,
  type ClientWritableStream,
  createMetadata,
  createServer,
  type IGrpcServerProps,
  type Metadata,
  type ServerDuplexStream,
  type ServerReadableStream,
  type ServerUnaryCall,
  type ServerWritableStream,
  type ServiceClient,
  type ServiceError,
  status,
  type TUnaryCallback,
} from '@grpc.ts/core';
import { GrpcClient, GrpcService } from '@grpc.ts/nestjs-client';
import {
  type CallHandler,
  Controller,
  type ExecutionContext,
  type INestMicroservice,
  Module,
  Scope,
  type Type,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Payload, RpcException } from '@nestjs/microservices';
import { map, Observable, of, throwError } from 'rxjs';

import {
  GrpcBidiStreamingMethod,
  GrpcClientStreamingMethod,
  GrpcServerStreamingMethod,
  GrpcUnaryMethod,
} from '../decorators';
import { GrpcServer } from '../GrpcServer';

interface IMessage {
  text: string;
}

interface IEchoClient extends ServiceClient {
  send(request: IMessage, metadata?: Metadata): Promise<IMessage>;
  watch(request: IMessage, metadata?: Metadata): ClientReadableStream<IMessage>;
  upload(
    callback: (error: ServiceError | null, response?: IMessage) => void,
  ): ClientWritableStream<IMessage>;
  chat(): ClientDuplexStream<IMessage, IMessage>;
}

class Consumer {
  public client!: IEchoClient;
}

GrpcService({
  serviceName: 'Echo',
  packageName: 'test',
})(Consumer.prototype, 'client');

function decorate(
  controller: Type<unknown>,
  method: string,
  decorator: MethodDecorator,
): void {
  const descriptor = Object.getOwnPropertyDescriptor(
    controller.prototype,
    method,
  );

  if (!descriptor) {
    throw new Error(`Missing method ${method}`);
  }

  decorator(controller.prototype, method, descriptor);
}

function collect(stream: ClientReadableStream<IMessage>): Promise<IMessage[]> {
  return new Promise((resolve, reject) => {
    const messages: IMessage[] = [];
    stream.on('data', (message: IMessage) => messages.push(message));
    stream.on('end', () => resolve(messages));
    stream.on('error', reject);
  });
}

describe('#GrpcServer', () => {
  let directory: string;
  let options: Pick<IGrpcServerProps, 'url' | 'package'>;
  let app: INestMicroservice | undefined;
  let strategy: GrpcServer;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nest-grpc-'));

    await writeFile(
      join(directory, 'echo.proto'),
      `syntax = "proto3";
      package test;
      message Message { string text = 1; }
      service Echo {
        rpc Send(Message) returns (Message);
        rpc Watch(Message) returns (stream Message);
        rpc Upload(stream Message) returns (Message);
        rpc Chat(stream Message) returns (stream Message);
      }`,
    );

    options = {
      url: `unix:${join(directory, 'grpc.sock')}`,
      package: {
        packageName: 'test',
        protoPath: join(directory, 'echo.proto'),
      },
    };
  });

  afterEach(async () => {
    await app?.close();

    app = undefined;

    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  async function createApplication(
    controller: Type<unknown>,
  ): Promise<INestMicroservice> {
    class AppModule {}

    Module({
      imports: [await GrpcClient.register(options)],
      controllers: [controller],
      providers: [Consumer],
    })(AppModule);

    strategy = new GrpcServer(options);

    app = await NestFactory.createMicroservice(AppModule, {
      strategy,
      logger: false,
      abortOnError: false,
    });

    return app;
  }

  async function start(controller: Type<unknown>): Promise<IEchoClient> {
    const application = await createApplication(controller);

    await application.listen();

    return application.get(Consumer).client;
  }

  describe('.listen', () => {
    suite('when controllers expose all four RPC types with aliases', () => {
      it('injects clients and binds each core handler signature through Nest', async () => {
        class EchoController {
          public renamedUnary(
            request: IMessage,
            metadata: Metadata,
            call: ServerUnaryCall<IMessage, IMessage>,
            callback: TUnaryCallback<IMessage>,
          ): void {
            expect(metadata.get('test')).toEqual(['metadata']);
            expect(call.request).toEqual(request);
            callback(null, request);
          }

          public renamedWatch(
            call: ServerWritableStream<IMessage, IMessage>,
          ): void {
            call.write(call.request);
            call.write(call.request);
            call.end();
          }

          public renamedUpload(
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

          public renamedChat(
            call: ServerDuplexStream<IMessage, IMessage>,
          ): void {
            call.on('data', (message: IMessage) => call.write(message));
            call.on('end', () => call.end());
          }
        }

        Controller()(EchoController);

        for (const [method, rpcName, factory] of [
          ['renamedUnary', 'Send', GrpcUnaryMethod],
          ['renamedWatch', 'Watch', GrpcServerStreamingMethod],
          ['renamedUpload', 'Upload', GrpcClientStreamingMethod],
          ['renamedChat', 'Chat', GrpcBidiStreamingMethod],
        ] as const) {
          decorate(
            EchoController,
            method,
            factory({
              serviceName: 'Echo',
              rpcName,
              options: {
                package: 'test',
              },
            }),
          );
        }

        const client = await start(EchoController);
        const message = {
          text: 'hello',
        };

        await expect(
          client.send(
            message,
            createMetadata({
              test: 'metadata',
            }),
          ),
        ).resolves.toEqual(message);
        await expect(collect(client.watch(message))).resolves.toEqual([
          message,
          message,
        ]);

        const uploaded = new Promise<IMessage | undefined>(
          (resolve, reject) => {
            const stream = client.upload((error, response) => {
              if (error) {
                reject(error);
                return;
              }

              resolve(response);
            });
            stream.write(message);
            stream.write(message);
            stream.end();
          },
        );

        await expect(uploaded).resolves.toEqual({
          text: 'hello,hello',
        });

        const duplex = client.chat();
        const responses = collect(duplex);
        duplex.write(message);
        duplex.end();

        await expect(responses).resolves.toEqual([message]);
      });
    });

    suite('when explicit parameter pipes, interceptors, and request scope are used', () => {
      it('preserves argument metadata and resolves a fresh controller for each request', async () => {
        let instances = 0;

        class ScopedController {
          #id = ++instances;

          public renamed(request: IMessage): Observable<IMessage> {
            return of({
              text: `${request.text}:${this.#id}`,
            });
          }
        }

        Controller({
          scope: Scope.REQUEST,
        })(ScopedController);
        Payload(undefined, {
          transform(value: IMessage): IMessage {
            return {
              text: value.text.toUpperCase(),
            };
          },
        })(ScopedController.prototype, 'renamed', 0);
        decorate(
          ScopedController,
          'renamed',
          GrpcUnaryMethod({
            serviceName: 'Echo',
            rpcName: 'Send',
            options: {
              package: 'test',
            },
          }),
        );
        decorate(
          ScopedController,
          'renamed',
          UseInterceptors({
            intercept(
              _context: ExecutionContext,
              next: CallHandler<IMessage>,
            ): Observable<IMessage> {
              return next.handle().pipe(
                map((message) => {
                  return {
                    text: `${message.text}:intercepted`,
                  };
                }),
              );
            },
          }),
        );

        const client = await start(ScopedController);
        const first = await client.send({
          text: 'hello',
        });
        const second = await client.send({
          text: 'hello',
        });

        expect(first.text).toMatch(/^HELLO:\d+:intercepted$/);
        expect(second.text).toMatch(/^HELLO:\d+:intercepted$/);
        expect(first.text).not.toBe(second.text);
      });
    });

    suite('when Nest filters produce gRPC errors for any RPC type', () => {
      it('preserves status codes for unary, server, client, and bidi streams', async () => {
        class FailureController {
          public send(): Observable<never> {
            return throwError(
              () =>
                new RpcException({
                  code: status.INVALID_ARGUMENT,
                  details: 'invalid payload',
                }),
            );
          }

          public async watch(): Promise<void> {
            throw new RpcException({
              code: status.PERMISSION_DENIED,
              details: 'watch denied',
            });
          }

          public upload(): void {
            throw new RpcException({
              code: status.RESOURCE_EXHAUSTED,
              details: 'upload denied',
            });
          }

          public chat(): void {
            throw new Error('guard should prevent execution');
          }
        }

        Controller()(FailureController);

        for (const [method, factory] of [
          ['send', GrpcUnaryMethod],
          ['watch', GrpcServerStreamingMethod],
          ['upload', GrpcClientStreamingMethod],
          ['chat', GrpcBidiStreamingMethod],
        ] as const) {
          decorate(
            FailureController,
            method,
            factory({
              serviceName: 'Echo',
              options: {
                package: 'test',
              },
            }),
          );
        }

        decorate(
          FailureController,
          'chat',
          UseGuards({
            canActivate(): never {
              throw new RpcException({
                code: status.UNAUTHENTICATED,
                details: 'chat denied',
              });
            },
          }),
        );

        const client = await start(FailureController);

        await expect(
          client.send({
            text: '',
          }),
        ).rejects.toMatchObject({
          code: status.INVALID_ARGUMENT,
          details: 'invalid payload',
        });
        await expect(
          collect(
            client.watch({
              text: '',
            }),
          ),
        ).rejects.toMatchObject({
          code: status.PERMISSION_DENIED,
          details: 'watch denied',
        });
        await expect(
          new Promise((resolve, reject) => {
            client
              .upload((error, response) => {
                if (error) {
                  reject(error);
                  return;
                }

                resolve(response);
              })
              .end();
          }),
        ).rejects.toMatchObject({
          code: status.RESOURCE_EXHAUSTED,
          details: 'upload denied',
        });
        await expect(collect(client.chat())).rejects.toMatchObject({
          code: status.UNAUTHENTICATED,
          details: 'chat denied',
        });
      });
    });

    suite('when a client cancels a streaming call', () => {
      it('unsubscribes the Nest observable pipeline', async () => {
        let disposed!: () => void;
        const disposal = new Promise<void>((resolve) => {
          disposed = resolve;
        });

        class StreamingController {
          public watch(
            call: ServerWritableStream<IMessage, IMessage>,
          ): Observable<void> {
            return new Observable(() => {
              call.write(call.request);
              return disposed;
            });
          }
        }

        Controller()(StreamingController);
        decorate(
          StreamingController,
          'watch',
          GrpcServerStreamingMethod({
            serviceName: 'Echo',
            options: {
              package: 'test',
            },
          }),
        );

        const client = await start(StreamingController);
        const stream = client.watch({
          text: 'cancel',
        });
        const error = new Promise<Error>((resolve) =>
          stream.once('error', resolve),
        );

        await new Promise<void>((resolve) => stream.once('data', resolve));

        stream.cancel();

        await expect(error).resolves.toMatchObject({
          code: status.CANCELLED,
        });
        await disposal;
      });
    });
  });

  describe('.close', () => {
    suite('when the transport closes during an active RPC', () => {
      it('makes concurrent shutdowns wait for the active response', async () => {
        let entered!: () => void;
        let complete!: () => void;
        const started = new Promise<void>((resolve) => {
          entered = resolve;
        });
        const completion = new Promise<void>((resolve) => {
          complete = resolve;
        });

        class SlowController {
          public async send(request: IMessage): Promise<IMessage> {
            entered();

            await completion;

            return request;
          }
        }

        Controller()(SlowController);
        decorate(
          SlowController,
          'send',
          GrpcUnaryMethod({
            serviceName: 'Echo',
            options: {
              package: 'test',
            },
          }),
        );

        const client = await start(SlowController);
        const response = client.send({
          text: 'in-flight',
        });

        await started;

        const closing = strategy.close();
        let closed = false;
        const concurrentClosing = strategy.close().then(() => {
          closed = true;
        });

        await setImmediate();

        expect(closed).toBe(false);
        complete();

        await expect(response).resolves.toEqual({
          text: 'in-flight',
        });
        await closing;
        await concurrentClosing;

        expect(closed).toBe(true);
      });
    });
  });

  describe('.listen', () => {
    for (const invalid of ['server', 'method', 'type'] as const) {
      suite(`when registration has an invalid ${invalid}`, () => {
        it('rejects Nest startup and releases the bound server', async () => {
          class InvalidController {
            public send(): void {}
          }

          Controller()(InvalidController);
          decorate(
            InvalidController,
            'send',
            (invalid === 'type' ? GrpcBidiStreamingMethod : GrpcUnaryMethod)({
              serviceName: 'Echo',
              rpcName: invalid === 'method' ? 'Missing' : 'Send',
              serverName: invalid === 'server' ? 'missing' : undefined,
              options: {
                package: 'test',
              },
            }),
          );

          const application = await createApplication(InvalidController);

          await expect(application.listen()).rejects.toThrow(
            invalid === 'server'
              ? 'Unknown server'
              : invalid === 'method'
                ? 'does not have'
                : 'not a bidi RPC',
          );

          const replacement = await createServer(options);

          replacement.server.forceShutdown();
        });
      });
    }
  });
});
