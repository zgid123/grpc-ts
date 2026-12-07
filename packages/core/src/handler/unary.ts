import type {
  handleUnaryCall,
  Metadata,
  ServerUnaryCall,
  ServiceError,
  StatusObject,
} from '@grpc/grpc-js';

export type TUnaryCallback<ResponseType> = (
  err: Error | ServiceError | Partial<StatusObject> | null,
  value?: ResponseType,
) => void;

export type TUnaryHandlerFunc<TRequest = unknown, TResponse = unknown> = (
  request: TRequest,
  metadata: Metadata,
  call: ServerUnaryCall<TRequest, TResponse>,
  callback: TUnaryCallback<TResponse>,
) => TResponse | void | Promise<TResponse> | Promise<void>;

interface ICreateUnaryHandlerParams {
  impl: TUnaryHandlerFunc;
}

export function createUnaryHandler({
  impl,
}: ICreateUnaryHandlerParams): handleUnaryCall<unknown, unknown> {
  return (call, callback) => {
    let completed = false;

    const complete: TUnaryCallback<unknown> = (error, value) => {
      if (completed) {
        return;
      }

      completed = true;
      callback(error, value);
    };

    Promise.resolve()
      .then(() => impl(call.request, call.metadata, call, complete))
      .then((value) => {
        if (value !== undefined) {
          complete(null, value);
        }
      })
      .catch((error: unknown) => {
        complete(error instanceof Error ? error : new Error(String(error)));
      });
  };
}
