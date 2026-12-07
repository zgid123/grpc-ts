# CLI

## Install

::: code-group

```sh [npm]
npm add -D @grpc.ts/cli @grpc.ts/core
```

```sh [pnpm]
pnpm add -D @grpc.ts/cli @grpc.ts/core
```

```sh [yarn]
yarn add -D @grpc.ts/cli @grpc.ts/core
```

:::

## Configure

```ts
// grpc-cli.ts

import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  src: '../proto',
  paths: ['../proto/**/*.proto'],
  external: ['google.protobuf'],
};

export default config;
```

### Preserve proto directories with `src`

Set `src` to the directory that contains your proto files. The CLI removes this root from each selected file's path and keeps the remaining directories under `output`.

For a project with `.proto/test.proto` and `.proto/abc/test.proto`, create this `grpc-cli.ts` in the project root:

```ts
import type { IConfigProps } from '@grpc.ts/cli';

export default {
  src: './.proto',
  paths: ['./.proto/**/*.proto'],
  output: './generated',
} satisfies IConfigProps;
```

Run `pnpm gen-grpc-typing` from that project root. The resulting layout is:

```text
project/
├── grpc-cli.ts
├── .proto/
│   ├── test.proto
│   └── abc/
│       └── test.proto
└── generated/
    ├── test.interface.ts
    └── abc/
        └── test.interface.ts
```

| Option | Purpose in this example |
| --- | --- |
| `src` | Sets `.proto` as the root used to calculate output subdirectories. |
| `paths` | Selects all proto files under `.proto`, including subdirectories. |
| `output` | Sets `generated` as the destination for the generated typings. |

`src` does not select files by itself: you must still set `paths`. All three paths are relative to the CLI working directory. In particular, `paths` is not relative to `src`: use `./.proto/**/*.proto`, not just `**/*.proto`, to select this tree.

Imports between generated files are adjusted automatically. A reference from the root file to the nested file uses `./abc/test.interface`; a reference in the other direction uses `../test.interface`.

`src` is optional. Without it, all files go directly into `output`; the two `test.proto` files above would collide and generation would fail. With `src`, their different directories keep them separate. Selected files outside `src` are rejected; choose a common parent directory if your inputs span multiple folders.

When using `monorepo`, the same relative directories are preserved under the generated package's `src` folder, and compiler entries and package export targets follow that layout.

### Configuration loading

The CLI loads TypeScript configuration and its imports without type-checking. Use your project's TypeScript checks to validate configuration types.

The CLI looks for `grpc-cli.ts` in the current working directory:

- If the file is missing, it uses the defaults (`paths: []`), generates no files, and exits successfully.
- If the file exists but contains invalid syntax, throws an error, or imports a missing module, generation stops and exits with code `1`.
- File access errors, such as permission errors, also stop generation with code `1`.

Only a missing configuration file is ignored. Errors in an existing configuration are reported instead of silently falling back to defaults.

## Run Script

::: code-group

```sh [npm]
npm run gen-grpc-typing
```

```sh [pnpm]
pnpm gen-grpc-typing
```

```sh [yarn]
yarn gen-grpc-typing
```

:::

Default output will be `protobufTypings`. Change `output` option to specify the folder you want to store the typing files.

## Monorepo

In case you are working on a monorepo project and want to share generated typings to all mono projects. From version `1.2.0`, `@grpc.ts/cli` provides a config for this purpose.

```ts
// grpc-cli.ts

import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  src: '../proto',
  paths: ['../proto/**/*.proto'],
  external: ['google.protobuf'],
  monorepo: {
    multiEntries: true,
    packageName: '@data/grpc',
    workspacePath: './packages',
  },
};

export default config;
```

This will initialize `package.json` and `tsconfig.json` at the path `./packages/@data/grpc`. Also exports multi-entries using `package exports`.

Install the package, import type and use.

::: code-group

```sh [npm]
npm --workspace=my-workspace add -D @data/grpc
```

```sh [pnpm]
pnpm --filter=my-workspace add -D @data/grpc
```

```sh [yarn]
yarn workspace my-workspace add -D @data/grpc
```

:::

```ts
import type {
  IExampleService,
  ISendMessageRequest,
} from '@data/grpc/example3.interface';
```
