# @grpc.ts/server-commons

`createServers` accepts one configuration or an array of configurations and returns
servers keyed by `serverName`. An omitted name uses the empty string as the key.
An empty array returns an empty object.

Names must be unique, including the default name. Duplicate names reject before
any resources are created.

Initialization is all-or-nothing: if any configuration fails, the function waits
for all attempts to settle, force-shuts down successfully bound servers, and rejects with an
`AggregateError`. Each entry in `errors` identifies the configuration name and
preserves the original error as `cause`.

This changes the previous behavior, which silently omitted failed configurations.
Callers must handle initialization rejection instead of expecting a partial result.

After successful initialization, the caller owns shutdown of the returned servers.
