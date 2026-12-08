import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { ClientModule } from './client/client.module';
import { ServerModule } from './server/server.module';
import { StreamsModule } from './streams/streams.module';

@Module({
  imports: [ServerModule, ClientModule, StreamsModule],
  controllers: [AppController],
})
export class AppModule {}
