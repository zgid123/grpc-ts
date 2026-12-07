# API Reference

All features of `@grpc.ts`

## CLI

Configuration is read from `grpc-cli.ts` in the CLI working directory. A missing file uses defaults and generates no output because `paths` defaults to `[]`. Syntax errors, failed imports, runtime errors, and access errors are reported and exit with code `1`; they do not fall back to defaults. See [Configuration loading](./cli.md#configuration-loading).

### src

- Type: `string | undefined`
- Default: `undefined`
- Required: `false`

Root directory used to preserve the folder structure of selected proto files. It accepts a directory path, not a glob pattern, and is resolved from the CLI working directory.

```ts
import type { IConfigProps } from '@grpc.ts/cli';

export default {
  src: './.proto',
  paths: ['./.proto/**/*.proto'],
  output: './generated',
} satisfies IConfigProps;
```

| Input | Generated file |
| --- | --- |
| `.proto/test.proto` | `generated/test.interface.ts` |
| `.proto/abc/test.proto` | `generated/abc/test.interface.ts` |

- `src` controls the relative output layout; `paths` controls which files are selected.
- Setting `src` alone does not select inputs. `paths` still defaults to `[]`.
- `paths` remains relative to the working directory, not to `src`.
- Every selected file must be inside `src`; otherwise generation fails before writing source files.
- Omitting `src` keeps flat output. Files with the same basename then collide and are rejected.
- With `monorepo`, directories are preserved under the generated package's `src` folder instead of `output`.

See [Preserve proto directories with src](./cli.md#preserve-proto-directories-with-src) for the complete directory layout and generated import behavior.

### paths

- Type: `string | string[] | undefined`
- Default: `[]`
- Required: `false`

Glob patterns selecting proto files, relative to the CLI working directory. Use `**/*.proto` to include subdirectories.

```ts
import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  src: '../proto',
  paths: ['../proto/**/*.proto'],
};

export default config;
```

### external

- Type: `string[] | undefined`
- Default: `['google.protobuf']`
- Required: `false`

Third party data type.

### output

- Type: `string | undefined`
- Default: `'protobufTypings'`
- Required: `false`

Path to folder where the typing files will be generated for TypeScript.

```ts
import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  output: './grpc-types',
  paths: './_protos/**/*.proto',
};

export default config;
```

### buildDir

- Type: `string | undefined`
- Default: `'dist'`
- Required: `false`

Build folder where stores the built files after running `tsc`, `tsup`, ... If `engine` of `monorepo` config is set, it will use `outDir` of the engine instead.

### monorepo

- Type: `IMonorepoOutputProps`
- Default: `undefined`
- Required: `false`

Monorepo configuration, instead of creating files to the `output` option, CLI will create a workspace to for those files as a mono package inside monorepo project.

This option will override the option `output`.

If `package.json` and `tsconfig.json` already existed, CLI will not touch those files again.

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

#### packageName

- Type: `string`
- Required: `true`

Name of the package, CLI will set to the `name` option of `package.json`.

#### workspacePath

- Type: `string`
- Required `true`

Path of the workspace that is set up for `npm`/`yarn`/`pnpm` workspaces.

#### multiEntries

- Type: `boolean`
- Default: `undefined`
- Required: `false`

If you want to have multi-entries using `package exports`, set this true. Else leave it as it is.

#### compiler

- Type: `ITsupConfigProps`
- Default: `undefined`
- Required: `false`

Set up compiler for the package. Use this option if your project needs to build the mono package before using.

At the moment, only support for `tsup`. Other like `rollup`, ..., you should set up after CLI finishes the setup.
