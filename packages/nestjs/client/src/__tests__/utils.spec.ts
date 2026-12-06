import { describe, expect, it, suite } from 'vitest';

import { normalizePattern } from '../utils';

describe('#normalizePattern', () => {
  suite('when client and package names are omitted', () => {
    it('creates the default injection token', () => {
      expect(
        normalizePattern({
          serviceName: 'Echo',
        }),
      ).toBe('grpc::Echo');
    });
  });

  suite('when client and package names are present', () => {
    it('includes both names in the injection token', () => {
      expect(
        normalizePattern({
          serviceName: 'Echo',
          clientName: 'billing',
          packageName: 'example.v1',
        }),
      ).toBe('grpc::billing::example.v1::Echo');
    });
  });
});
