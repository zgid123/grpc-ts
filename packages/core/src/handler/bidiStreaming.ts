import type { handleBidiStreamingCall } from '@grpc/grpc-js';

export type TBidiStreamingHandler<Request, Response> = (
  ...args: Parameters<handleBidiStreamingCall<Request, Response>>
) => void | Promise<void>;

interface ICreateBidiStreamingHandlerParams<Request, Response> {
  impl: TBidiStreamingHandler<Request, Response>;
}

export function createBidiStreamingHandler<Request, Response>({
  impl,
}: ICreateBidiStreamingHandlerParams<
  Request,
  Response
>): handleBidiStreamingCall<Request, Response> {
  return async (call) => {
    try {
      await impl(call);
    } catch (error) {
      if (!call.writableEnded && !call.cancelled) {
        call.emit(
          'error',
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    }
  };
}
