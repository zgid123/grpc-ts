import { status } from '../../index';
import { withHandlerTransport } from '../fixtures/handlerTransport';

describe('#addServerStreamingHandler', () => {
  for (const state of ['open', 'ended', 'cancelled'] as const) {
    suite(`when the handler rejects on a ${state} stream`, () => {
      it('delivers the status for the first completion', async () => {
        await withHandlerTransport({
          async run(server, client) {
            const message = {
              text: 'reply',
            };
            const started = Promise.withResolvers<void>();
            const finished = Promise.withResolvers<void>();
            server.addServerStreamingHandler('Echo', 'Watch', async (call) => {
              const cancelled = new Promise<void>((resolve) => {
                call.once('cancelled', resolve);
              });
              started.resolve();

              if (state === 'ended') {
                call.write(message);
                call.end();
              } else if (state === 'cancelled') {
                await cancelled;
              }

              finished.resolve();
              throw new Error('stream failed');
            });

            const stream = client.watch(message);
            const replies = stream[Symbol.asyncIterator]();
            const first = replies.next();

            if (state === 'ended') {
              await expect(first).resolves.toMatchObject({
                value: message,
              });
              await expect(replies.next()).resolves.toMatchObject({
                done: true,
              });
            } else {
              const failure = expect(first).rejects.toMatchObject({
                code: state === 'cancelled' ? status.CANCELLED : status.UNKNOWN,
              });

              if (state === 'cancelled') {
                await started.promise;

                stream.cancel();
              }

              await failure;
            }

            await finished.promise;
          },
        });
      });
    });
  }
});
