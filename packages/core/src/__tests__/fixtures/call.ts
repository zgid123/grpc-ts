import { PassThrough } from 'node:stream';
import { Metadata } from '@grpc/grpc-js';

export function createCall() {
  return Object.assign(
    new PassThrough({
      objectMode: true,
    }),
    {
      request: 'request',
      metadata: new Metadata(),
      cancelled: false,
      getPeer: () => 'test',
      getHost: () => 'localhost',
      getDeadline: () => Infinity,
      getPath: () => '/Test/Call',
      sendMetadata: () => {},
    },
  );
}
