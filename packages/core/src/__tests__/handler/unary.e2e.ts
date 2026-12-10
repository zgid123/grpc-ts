import { createMetadata } from '../../index';
import { withHandlerTransport } from '../fixtures/handlerTransport';

describe('#addUnaryHandler', () => {
  suite('when an asynchronous handler returns a response', () => {
    it('delivers the request and call metadata to the handler', async () => {
      await withHandlerTransport({
        async run(server, client) {
          server.addUnaryHandler<{ text: string }, { text: string }>(
            'Echo',
            'Send',
            async (request, metadata, call) => {
              return {
                text: [
                  request.text,
                  metadata.get('trace')[0],
                  call.getPath(),
                ].join(':'),
              };
            },
          );

          await expect(
            client.send(
              {
                text: 'request',
              },
              createMetadata({
                trace: 'test',
              }),
            ),
          ).resolves.toEqual({
            text: 'request:test:/Echo/Send',
          });
        },
      });
    });
  });
});
