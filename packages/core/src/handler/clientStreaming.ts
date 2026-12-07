import type { handleClientStreamingCall } from '@grpc/grpc-js';

export type TClientStreamingHandler<Request, Response> = (
  ...args: Parameters<handleClientStreamingCall<Request, Response>>
) => void | Promise<void>;

interface ICreateClientStreamingHandlerParams<Request, Response> {
  impl: TClientStreamingHandler<Request, Response>;
}

export function createClientStreamingHandler<Request, Response>({
  impl,
}: ICreateClientStreamingHandlerParams<
  Request,
  Response
>): handleClientStreamingCall<Request, Response> {
  return async (call, callback) => {
    let completed = false;

    const complete: typeof callback = (...args) => {
      if (completed) {
        return;
      }

      completed = true;
      callback(...args);
    };

    try {
      await impl(call, complete);
    } catch (error) {
      complete(error instanceof Error ? error : new Error(String(error)));
    }
  };
}
