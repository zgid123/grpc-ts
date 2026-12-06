import { describe, expect, it, suite } from 'vitest';

import { topologicalGroup } from '../../tasks/topologicalGroup';
import { protoData } from '../fixtures/proto';

describe('#topologicalGroup', () => {
  suite('when dependencies appear after their consumers', () => {
    it('orders dependency layers and consumes the input array', () => {
      const base = protoData({
        packageName: 'base',
      });
      const middle = protoData({
        packageName: 'middle',
        dependencies: ['base'],
      });
      const leaf = protoData({
        packageName: 'leaf',
        dependencies: ['base', 'middle'],
      });
      const input = [leaf, middle, base];

      expect(topologicalGroup(input)).toEqual([[base], [middle], [leaf]]);
      expect(input).toEqual([]);
    });
  });

  suite('when independent files include an ignored file and a root namespace', () => {
    it('groups the usable files together without copying them', () => {
      const root = protoData({
        packageName: '',
      });
      const named = protoData({
        packageName: 'named',
      });
      const result = topologicalGroup([null, root, named]);

      expect(result).toEqual([[root, named]]);
      expect(result[0]?.[0]).toBe(root);
    });
  });

  suite('when there are no usable files', () => {
    it('returns no groups', () => {
      expect(topologicalGroup([])).toEqual([]);
      expect(topologicalGroup([null])).toEqual([]);
    });
  });
});
