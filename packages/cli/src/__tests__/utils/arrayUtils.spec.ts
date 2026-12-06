import { describe, expect, it, suite } from 'vitest';

import { group, wrapArray } from '../../utils/arrayUtils';

describe('#wrapArray', () => {
  suite('when given an array', () => {
    it('preserves the original array identity', () => {
      const input = ['one'];

      expect(wrapArray(input)).toBe(input);
    });
  });

  suite('when given a scalar or an absent value', () => {
    it('wraps the value without discarding it', () => {
      expect(wrapArray('one')).toEqual(['one']);
      expect(wrapArray(null)).toEqual([null]);
      expect(wrapArray(undefined)).toEqual([undefined]);
    });
  });
});

describe('#group', () => {
  suite('when multiple items share a key', () => {
    it('keeps the last item and preserves its identity', () => {
      const first = {
        id: 'one',
        value: 1,
      };
      const last = {
        id: 'one',
        value: 2,
      };
      const result = group<Record<string, typeof first>>(
        [first, last],
        (item: typeof first) => item.id,
      );

      expect(result.one).toBe(last);
      expect(first.value).toBe(1);
    });
  });

  suite('when the input is empty', () => {
    it('returns an empty record', () => {
      expect(group([], () => 'unused')).toEqual({});
    });
  });
});
