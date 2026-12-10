import { createMetadata, type StatusObject } from '../../index';
import { withHandlerTransport } from '../fixtures/handlerTransport';

describe('#addClientStreamingHandler', () => {
  suite('when the handler completes with trailers and then rejects', () => {
    it('delivers the successful response and its trailers', async () => {
      await withHandlerTransport({
        async run(server, client) {
          const response = {
            text: 'response',
          };
          server.addClientStreamingHandler(
            'Echo',
            'Upload',
            (_call, callback) => {
              callback(
                null,
                response,
                createMetadata({
                  trace: 'completed',
                }),
              );
              throw new Error('late failure');
            },
          );

          const result = Promise.withResolvers<unknown>();
          const completed = Promise.withResolvers<StatusObject>();
          const stream = client.upload((error, value) => {
            if (error) {
              result.reject(error);
            } else {
              result.resolve(value);
            }
          });
          stream.once('status', completed.resolve);
          stream.end();

          await expect(result.promise).resolves.toEqual(response);

          const { metadata } = await completed.promise;

          expect(metadata.get('trace')).toEqual(['completed']);
        },
      });
    });
  });
});
