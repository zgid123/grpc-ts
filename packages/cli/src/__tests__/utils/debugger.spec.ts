import { describe, expect, it, suite } from 'vitest';

import { sleep } from '../../utils/debugger';

describe('#sleep', () => {
  suite('when no delay is requested', () => {
    it('returns synchronously for zero and negative durations', () => {
      expect(sleep(0)).toBeUndefined();
      expect(sleep(-1)).toBeUndefined();
    });
  });
});
