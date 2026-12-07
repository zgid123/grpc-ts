import { describe, expect, it, suite, vi } from 'vitest';

import { createUnaryHandler } from '../../handler/unary';
import { createCall } from '../fixtures/call';

describe('#createUnaryHandler', () => {
  suite('when an implementation returns a response', () => {
    it('passes the request and metadata and resolves the response through the callback', async () => {
      const call = createCall();
      const impl = vi.fn(async () => 'response');
      const handler = createUnaryHandler({
        impl,
      });

      const response = await new Promise((resolve, reject) => {
        handler(call, (error, value) => {
          if (error) {
            reject(error);
          } else {
            resolve(value);
          }
        });
      });

      expect(response).toBe('response');
      expect(impl).toHaveBeenCalledWith(
        call.request,
        call.metadata,
        call,
        expect.any(Function),
      );
    });
  });
});
