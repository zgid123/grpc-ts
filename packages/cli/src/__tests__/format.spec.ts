import { describe, expect, it, suite } from 'vitest';

import { format, makeMessageInterface } from '../tasks/createContent/utils';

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

describe('#format', () => {
  suite('when the generated TypeScript has invalid syntax', () => {
    it('rejects instead of silently writing invalid code', async () => {
      await expect(format('export interface {')).rejects.toBeInstanceOf(
        SyntaxError,
      );
    });
  });

  suite('when formatting TypeScript code', () => {
    it('formats using Biome', async () => {
      const input = 'const x:number=1;\n';
      const output = await format(input);

      expect(output).toContain('const x: number = 1');
    });
  });

  suite('when formatting JSON', () => {
    it('formats json string using Biome', async () => {
      const input = '{"name":"test","version":"1.0.0"}';
      const output = await format(input, { parser: 'json' });

      expect(output).toContain('"name": "test"');
      expect(output).toContain('\n');
    });
  });
});
