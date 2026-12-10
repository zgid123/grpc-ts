# @grpc.ts/core

## 1.2.0

### Minor Changes

- [#5](https://github.com/zgid123/grpc-ts/pull/5) [`4c9efb7`](https://github.com/zgid123/grpc-ts/commit/4c9efb7f22501dbb13ad24f40599008be0413c34) Thanks [@zgid123](https://github.com/zgid123)! - Add server-streaming, client-streaming, and bidirectional-streaming RPC handlers to core. Streaming client methods preserve native grpc-js streams, while unary methods and their aliases return promises. Scope handler registration to each server and validate RPC shapes. Handle asynchronous unary callbacks, thrown errors, and rejected promises with first-completion-wins semantics.
  
  Export the server stream and streaming-handler types for consumers and framework integrations.
  
  Allow each unary handler to specify its own request and response types while preserving the server wrapper’s default request type.
