import { Code } from '../index';
import { startEchoServer } from './fixtures/echoServer';
import type { IMessage } from './fixtures/protobufTypings/echo.interface';

describe('#serverStreamingHandler', () => {
  suite('when the handler sends two replies', () => {
    it('delivers both replies in order', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const first = {
        text: 'one',
      };
      const messages: IMessage[] = [];

      for await (const message of server.service.watch(first)) {
        messages.push(message);
      }

      expect(messages).toEqual([first, first]);
    });
  });

  suite('when the handler throws after sending a reply', () => {
    it('delivers the reply followed by the error status', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const replies = server.service
        .watch({
          text: 'fail',
        })
        [Symbol.asyncIterator]();

      await expect(replies.next()).resolves.toMatchObject({
        value: {
          text: 'fail',
        },
      });
      await expect(replies.next()).rejects.toMatchObject({
        code: Code.Aborted,
        details: 'Watch failed',
      });
    });
  });
});

describe('#bidiStreamingHandler', () => {
  suite('when the request stream is still open', () => {
    it('delivers a reply before the client finishes sending', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const first = {
        text: 'one',
      };
      const second = {
        text: 'two',
      };
      const stream = server.service.chat();
      const replies = stream[Symbol.asyncIterator]();
      stream.write(first);

      await expect(replies.next()).resolves.toMatchObject({
        value: first,
        done: false,
      });

      stream.end(second);

      await expect(replies.next()).resolves.toMatchObject({
        value: second,
        done: false,
      });
      await expect(replies.next()).resolves.toMatchObject({
        done: true,
      });
    });
  });

  suite('when the client cancels an active call', () => {
    it('aborts the running handler', async () => {
      const server = await startEchoServer();
      onTestFinished(server.close);

      const stream = server.service.chat();
      const replies = stream[Symbol.asyncIterator]();
      stream.write({
        text: 'first',
      });

      await expect(replies.next()).resolves.toMatchObject({
        value: {
          text: 'first',
        },
      });

      const nextReply = replies.next();
      stream.cancel();

      await expect(nextReply).rejects.toMatchObject({
        code: Code.Canceled,
      });
      await server.cancelled;
    });
  });
});
