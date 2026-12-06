import { describe, expect, it, suite } from 'vitest';

import { mergeObj } from '../../utils/objectUtils';

describe('#mergeObj', () => {
  suite('when arrays, objects, scalars, and new keys are merged', () => {
    it('mutates the source using the existing shallow merge rules', () => {
      const source = {
        items: ['old'],
        settings: {
          kept: true,
          replaced: 'old',
        },
        scalar: 'old',
        disabled: false,
      };
      const target = {
        items: ['new'],
        settings: {
          replaced: 'new',
        },
        scalar: 'new',
        disabled: true,
        extra: 2,
      };
      const result: unknown = mergeObj(source, target);

      expect(result).toBe(source);
      expect(result).toEqual({
        items: ['old', 'new'],
        settings: {
          kept: true,
          replaced: 'new',
        },
        scalar: 'new',
        disabled: true,
        extra: 2,
      });
      expect(target.items).toEqual(['new']);
    });
  });

  suite('when an existing nested object has another nested object', () => {
    it('replaces the nested property rather than recursively merging it', () => {
      const source = {
        options: {
          nested: {
            old: true,
          },
        },
      };
      const nested = {
        new: true,
      };
      const result = mergeObj(source, {
        options: {
          nested,
        },
      }) as typeof source & { options: { nested: typeof nested } };

      expect(result.options.nested).toBe(nested);
    });
  });
});
