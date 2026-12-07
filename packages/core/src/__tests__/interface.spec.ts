import { describe, expectTypeOf, it, suite } from 'vitest';

import type {
  ChannelCredentials,
  IChannelOptionsProps,
  IClientProps,
  IPackageProps,
  IServerProps,
  ServerCredentials,
} from '../index';

describe('public connection options', () => {
  suite('when configuring clients and servers', () => {
    it('accepts the same package and channel options with side-specific credentials', () => {
      type TPackageInput = IPackageProps | IPackageProps[];

      expectTypeOf<IClientProps['package']>().toEqualTypeOf<TPackageInput>();
      expectTypeOf<IServerProps['package']>().toEqualTypeOf<TPackageInput>();
      expectTypeOf<IClientProps['options']>().toEqualTypeOf<
        IChannelOptionsProps | undefined
      >();
      expectTypeOf<IServerProps['options']>().toEqualTypeOf<
        IChannelOptionsProps | undefined
      >();
      expectTypeOf<IClientProps['credentials']>().toEqualTypeOf<
        ChannelCredentials | undefined
      >();
      expectTypeOf<IServerProps['credentials']>().toEqualTypeOf<
        ServerCredentials | undefined
      >();
    });
  });
});
