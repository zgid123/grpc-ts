import { describe, expect, it, suite } from 'vitest';

import {
  createMetadata,
  dateToGrpcTimestamp,
  grpcTimestampToDate,
} from '../utils';

describe('#createMetadata', () => {
  suite('when given metadata params', () => {
    it('creates a Metadata instance with keys and values', () => {
      const metadata = createMetadata({
        'custom-header': 'test-value',
      });

      expect(metadata.get('custom-header')).toEqual(['test-value']);
    });
  });
});

describe('#dateToGrpcTimestamp', () => {
  suite('when converting a Date instance', () => {
    it('converts date to GrpcTimestamp accurately', () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      const timestamp = dateToGrpcTimestamp(now);

      expect(timestamp.seconds).toBe(Math.floor(now.getTime() / 1000));
      expect(timestamp.nanos).toBe(0);
    });
  });

  suite('when converting a string date', () => {
    it('converts date string to GrpcTimestamp accurately', () => {
      const timestamp = dateToGrpcTimestamp('2026-01-01T00:00:00.000Z');

      expect(timestamp.seconds).toBe(1767225600);
    });
  });
});

describe('#grpcTimestampToDate', () => {
  suite('when converting GrpcTimestamp back to Date', () => {
    it('matches original Date', () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      const timestamp = dateToGrpcTimestamp(now);
      const restored = grpcTimestampToDate(timestamp);

      expect(restored.getTime()).toBe(now.getTime());
    });
  });
});

describe('#timestamp precision', () => {
  suite('when converting milliseconds supplied as a number', () => {
    it('preserves fractional seconds in the protobuf timestamp', () => {
      const timestamp = dateToGrpcTimestamp(1_234);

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

describe('#createMetadata binary values', () => {
  suite('when the metadata includes a binary field', () => {
    it('preserves binary data and normalizes header names', () => {
      const binary = Buffer.from([0, 1, 255]);
      const metadata = createMetadata({
        'Trace-ID': 'trace',
        'payload-bin': binary,
      });

      expect(metadata.get('trace-id')).toEqual(['trace']);
      expect(metadata.get('payload-bin')).toEqual([binary]);
      expect(createMetadata({}).getMap()).toEqual({});
    });
  });

  suite('when a binary header has a string value', () => {
    it('retains the gRPC validation error', () => {
      expect(() =>
        createMetadata({
          'payload-bin': 'invalid',
        }),
      ).toThrow();
    });
  });
});
