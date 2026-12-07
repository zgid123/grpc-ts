import { describe, expect, it, suite, vi } from 'vitest';

import { createClientStreamingHandler } from '../../handler/clientStreaming';
import { createCall } from '../fixtures/call';

describe('#createClientStreamingHandler', () => {
  suite('when a callback succeeds before the implementation rejects', () => {
    it('forwards the response and trailers exactly once', async () => {
      const call = createCall();
      const callback = vi.fn();
      const handler = createClientStreamingHandler<string, string>({
        impl: async (_call, complete) => {
          complete(null, 'response', call.metadata);
          throw new Error('late failure');
        },
      });

      await handler(call, callback);

      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(null, 'response', call.metadata);
    });
  });
});
