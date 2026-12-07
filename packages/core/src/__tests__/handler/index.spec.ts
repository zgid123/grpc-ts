import { describe, expect, it, suite } from 'vitest';

import * as handlers from '../../handler';

describe('handler exports', () => {
  suite('when importing the handler directory', () => {
    it('exposes a factory for each RPC shape', () => {
      expect(handlers).toMatchObject({
        createUnaryHandler: expect.any(Function),
        createClientStreamingHandler: expect.any(Function),
        createServerStreamingHandler: expect.any(Function),
        createBidiStreamingHandler: expect.any(Function),
      });
    });
  });
});
