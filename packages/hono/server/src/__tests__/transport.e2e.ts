import { connect } from 'node:http2';

import { startEchoServer } from './fixtures/echoServer';

describe('#grpcHandler', () => {
  suite('when REST and native gRPC share an HTTP/2 listener', () => {
    it('serves the health check and the RPC on the same port', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const session = connect(`http://${server.url}`);

      try {
        const request = session.request({
          ':path': '/health',
        });
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString();
        }
        expect(body).toBe('healthy');
        await expect(
          server.service.send({
            text: 'hello',
          }),
        ).resolves.toEqual({
          text: 'hello',
        });
      } finally {
        session.destroy();
      }
    });
  });
});
