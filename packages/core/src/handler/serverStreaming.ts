import type { handleServerStreamingCall } from '@grpc/grpc-js';

export type TServerStreamingHandler<Request, Response> = (
  ...args: Parameters<handleServerStreamingCall<Request, Response>>
) => void | Promise<void>;

interface ICreateServerStreamingHandlerParams<Request, Response> {
  impl: TServerStreamingHandler<Request, Response>;
}

export function createServerStreamingHandler<Request, Response>({
  impl,
}: ICreateServerStreamingHandlerParams<
  Request,
  Response
>): handleServerStreamingCall<Request, Response> {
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
