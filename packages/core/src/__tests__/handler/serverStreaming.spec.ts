import { describe, expect, it, suite, vi } from 'vitest';

import { createServerStreamingHandler } from '../../handler/serverStreaming';
import { createCall } from '../fixtures/call';

describe('#createServerStreamingHandler', () => {
  for (const state of ['open', 'ended', 'cancelled'] as const) {
    suite(`when the implementation rejects on a ${state} call`, () => {
      it('reports the failure only while the stream can still respond', async () => {
        const call = createCall();
        const error = new Error('stream failed');
        const onError = vi.fn();
        call.on('error', onError);

        if (state === 'ended') {
          call.end();
        } else if (state === 'cancelled') {
          call.cancelled = true;
        }

        const handler = createServerStreamingHandler<string, string>({
          impl: async () => {
            throw error;
          },
        });

        await handler(call);

        if (state === 'open') {
          expect(onError).toHaveBeenCalledExactlyOnceWith(error);
        } else {
          expect(onError).not.toHaveBeenCalled();
        }
      });
    });
  }
});
