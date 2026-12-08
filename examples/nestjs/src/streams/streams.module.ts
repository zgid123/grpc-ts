import { GrpcClient } from '@grpc.ts/nestjs-client';
import { Module } from '@nestjs/common';

import { StreamsController } from './streams.controller';

@Module({
  imports: [
    GrpcClient.register({
      url: process.env.GRPC_URL ?? 'localhost:3010',
      package: {
        packageName: 'streaming.v1',
        protoPath: '../proto/streams.proto',
      },
    }),
  ],
  controllers: [StreamsController],
})
export class StreamsModule {}
