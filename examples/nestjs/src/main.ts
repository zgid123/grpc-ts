import { GrpcServer } from '@grpc.ts/nestjs-server';
import { NestFactory } from '@nestjs/core';
import detect from 'detect-port';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.connectMicroservice(
    GrpcServer.createService([
      {
        url: process.env.GRPC_URL ?? 'localhost:3010',
        package: [
          {
            packageName: 'streaming.v1',
            protoPath: '../proto/streams.proto',
          },
          {
            packageName: 'example.v1',
            protoPath: '../proto/example.proto',
          },
          {
            protoPath: '../proto/example3.proto',
          },
        ],
        packageDefinitionOptions: {
          oneofs: true,
          longs: String,
          enums: String,
          defaults: true,
        },
        options: {
          keepaliveTimeMs: 5_000,
        },
      },
      {
        serverName: 'test',
        url: process.env.GRPC_NAMED_URL ?? 'localhost:3011',
        package: [
          {
            packageName: 'example2.v1',
            protoPath: '../proto/example2.proto',
          },
        ],
        packageDefinitionOptions: {
          oneofs: true,
          longs: String,
          enums: String,
          defaults: true,
        },
        options: {
          keepaliveTimeMs: 5_000,
        },
      },
    ]),
  );

  app.enableShutdownHooks();

  const port = await detect(3_000);
  await app.startAllMicroservices();
  await app.listen(port);

  console.log(`Run on ${port}`);
}

bootstrap();
