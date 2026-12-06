import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { ClientModule } from './client/client.module';
import { ServerModule } from './server/server.module';

@Module({
  imports: [ServerModule, ClientModule],
  controllers: [AppController],
})
export class AppModule {}
