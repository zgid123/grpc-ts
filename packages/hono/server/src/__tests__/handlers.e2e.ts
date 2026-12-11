import { createMetadata } from '@grpc.ts/hono-client';

import type { unaryHandler } from '../handlers';
import { Code } from '../index';
import { echoMethod } from './fixtures/echoMethod';
import { startEchoServer } from './fixtures/echoServer';
import type { IMessage } from './fixtures/protobufTypings/echo.interface';

describe('#unaryHandler', () => {
  suite('when the method descriptor is server-streaming', () => {
    it('excludes streaming methods from the unary descriptor type', () => {
      const watch = echoMethod('watch', 'server_streaming');

      expectTypeOf(watch).not.toMatchTypeOf<
        Parameters<typeof unaryHandler>[0]
      >();
    });
  });

  suite('when the request contains text', () => {
    it('returns one reply', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const first = {
        text: 'one',
      };
      await expect(server.service.send(first)).resolves.toEqual(first);
      expect(server.completed).toEqual(['/echo.v1.Echo/Send']);
    });
  });

  suite('when two callers supply different request IDs', () => {
    it('returns the context for each caller', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const ids = ['alice', 'bob'];
      const replies = await Promise.all(
        ids.map((id) => {
          const metadata = createMetadata({
            'x-request-id': id,
          });
          return server.service.send(
            {
              text: 'who',
            },
            metadata,
          );
        }),
      );

      expect(replies.map((reply) => reply.text)).toEqual(ids);
    });
  });

  suite('when parent middleware denies access', () => {
    it('returns PERMISSION_DENIED before dispatch', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const metadata = createMetadata({
        'x-access': 'denied',
      });

      await expect(
        server.service.send(
          {
            text: 'blocked',
          },
          metadata,
        ),
      ).rejects.toMatchObject({
        code: Code.PermissionDenied,
      });
      expect(server.paths).toEqual([]);
    });
  });

  suite('when the handler rejects an empty message', () => {
    it('returns the status and error details', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      await expect(
        server.service.send({
          text: '',
        }),
      ).rejects.toMatchObject({
        code: Code.InvalidArgument,
        details: 'Missing text',
      });
    });
  });
});

describe('#clientStreamingHandler', () => {
  suite('when the client finishes uploading two messages', () => {
    it('returns one combined reply', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const first = {
        text: 'one',
      };
      const second = {
        text: 'two',
      };
      const response = new Promise<IMessage | undefined>((resolve, reject) => {
        const stream = server.service.upload((error, value) => {
          if (error) {
            reject(error);
          } else {
            resolve(value);
          }
        });
        stream.write(first);
        stream.end(second);
      });

      await expect(response).resolves.toEqual({
        text: 'onetwo',
      });
    });
  });
});
