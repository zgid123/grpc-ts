import { Inject } from '@nestjs/common';

import type { IGrpcServiceProps } from './interface';
import { normalizePattern } from './utils';

export const GrpcService = (props: IGrpcServiceProps) => {
  return Inject(normalizePattern(props));
};
