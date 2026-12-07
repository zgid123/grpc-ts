import { describe, expect, it, suite } from 'vitest';

import { GrpcTimestamp } from '../dataType';
import { dateToGrpcTimestamp, grpcTimestampToDate } from '../utils';

describe('GrpcTimestamp', () => {
  suite('when converting milliseconds supplied as a number', () => {
    it('preserves fractional seconds in the protobuf timestamp', () => {
      const timestamp = dateToGrpcTimestamp(1_234);

      expect(timestamp).toBeInstanceOf(GrpcTimestamp);
      expect(timestamp).toMatchObject({
        seconds: 1,
        nanos: 234_000_000,
      });
      expect(grpcTimestampToDate(timestamp).getTime()).toBe(1_234);
    });
  });

  suite('when proto-loader returns seconds as a string', () => {
    it('accepts the wire representation and retains milliseconds', () => {
      const timestamp = {
        seconds: '2',
        nanos: 123_000_000,
      } as unknown as Parameters<typeof grpcTimestampToDate>[0];

      expect(grpcTimestampToDate(timestamp).getTime()).toBe(2_123);
    });
  });
});
