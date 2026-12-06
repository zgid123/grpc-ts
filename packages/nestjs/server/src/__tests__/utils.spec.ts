import { describe, expect, it, suite } from 'vitest';

import { normalizePattern, omit } from '../utils';

describe('#omit', () => {
  suite('when requested keys are present', () => {
    it('returns a new object without mutating the original', () => {
      const source = {
        serviceName: 'Echo',
        isGrpc: true,
      };
      const result = omit(source, ['isGrpc']);

      expect(result).toEqual({
        serviceName: 'Echo',
      });
      expect(result).not.toBe(source);
      expect(source.isGrpc).toBe(true);
    });
  });
});

describe('#normalizePattern', () => {
  suite('when equivalent objects have different insertion orders', () => {
    it('normalizes nested objects and array elements deterministically', () => {
      const date = new Date('2026-01-01T00:00:00Z');
      const first = {
        service: 'Echo',
        options: {
          z: 1,
          a: 2,
        },
        items: [
          {
            z: false,
            a: null,
          },
        ],
        date,
      };
      const second = {
        date,
        items: [
          {
            a: null,
            z: false,
          },
        ],
        options: {
          a: 2,
          z: 1,
        },
        service: 'Echo',
      };

      expect(normalizePattern(first)).toBe(normalizePattern(second));
      expect(JSON.parse(normalizePattern(first)).date).toBe(date.toISOString());
      expect(Object.keys(first.options)).toEqual(['z', 'a']);
    });
  });
});
