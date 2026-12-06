import { describe, expect, it, suite } from 'vitest';

import {
  camelize,
  capitalize,
  combine,
  lowerFirstChar,
  toSnakeCase,
} from '../../utils/stringUtils';

for (const [name, convert, cases] of [
  [
    'capitalize',
    capitalize,
    [
      ['hello', 'Hello'],
      ['', ''],
      ['hELLO', 'HELLO'],
    ],
  ],
  [
    'lowerFirstChar',
    lowerFirstChar,
    [
      ['Hello', 'hello'],
      ['', ''],
      ['URL', 'uRL'],
    ],
  ],
  [
    'toSnakeCase',
    toSnakeCase,
    [
      ['GetMessage', 'get_message'],
      ['URLValue', 'u_r_l_value'],
      ['', ''],
    ],
  ],
] as const) {
  describe(`#${name}`, () => {
    for (const [input, expected] of cases) {
      suite(`when the input is ${JSON.stringify(input)}`, () => {
        it('converts the name without changing the remaining characters', () => {
          expect(convert(input)).toBe(expected);
        });
      });
    }
  });
}

describe('#camelize', () => {
  for (const input of [
    'Hello world',
    'Hello-world',
    'Hello_world',
    'Hello/world',
  ]) {
    suite(`when words are separated in ${input}`, () => {
      it('produces a lower camel-case name', () => {
        expect(camelize(input)).toBe('helloWorld');
      });
    });
  }

  suite('when uppercase is requested', () => {
    it('preserves an uppercase initial', () => {
      expect(
        camelize('Hello_world', {
          uppercase: true,
        }),
      ).toBe('HelloWorld');
    });
  });
});

describe('#combine', () => {
  suite('when no arguments are supplied', () => {
    it('returns an empty string', () => {
      expect(combine()).toBe('');
    });
  });

  suite('when strings include empty and missing values', () => {
    it('joins only nonempty strings using spaces by default', () => {
      expect(combine('one', '', undefined, 'two')).toBe('one two');
    });
  });

  suite('when a custom separator is supplied', () => {
    it('uses the separator without trimming values', () => {
      expect(
        combine(
          {
            joinWith: '/',
          },
          'root',
          undefined,
          ' child ',
        ),
      ).toBe('root/ child ');
    });
  });
});
