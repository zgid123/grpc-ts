import { describe, expect, it, suite } from 'vitest';

import { makeMessageInterface } from '../tasks/createContent/utils';

describe('#makeMessageInterface', () => {
  suite('when given package and message name', () => {
    it('generates the capitalized interface name with I prefix', () => {
      const result = makeMessageInterface({
        packageName: 'user.service',
        messageName: 'GetUserRequest',
      });

      expect(result).toBe('IUserServiceGetUserRequest');
    });
  });
});
