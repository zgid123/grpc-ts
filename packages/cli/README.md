A CLI to generate TypeScript typings from protobuf for gRPC.

This package is for supporting `@grpc.ts` packages.

# Install

```sh
npm install --save-dev @grpc.ts/cli @grpc.ts/core

# or

yarn add -D @grpc.ts/cli @grpc.ts/core

# or

pnpm add -D @grpc.ts/cli @grpc.ts/core
```

# Usage

- Create config file `grpc-cli.ts`

```ts
import type { IConfigProps } from '@grpc.ts/cli';

const config: IConfigProps = {
  paths: ['../proto/*.proto'],
  external: ['google.protobuf'],
};

export default config;
```

- Run script

```sh
pnpm gen-grpc-typing
```

Default output will be `protobufTypings`. Change `output` option to specify the folder you want to store the typing files.

The CLI loads `grpc-cli.ts` with [jiti](https://github.com/unjs/jiti), including imports from other TypeScript files. Configuration is transpiled without type-checking; use your project's TypeScript checks to validate it.

The CLI looks for `grpc-cli.ts` in the current working directory:

- If the file is missing, it uses the defaults (`paths: []`), generates no files, and exits successfully.
- If the file exists but contains invalid syntax, throws an error, or imports a missing module, generation stops and exits with code `1`.
- File access errors, such as permission errors, also stop generation with code `1`.

Only a missing configuration file is ignored. Errors in an existing configuration are reported instead of silently falling back to defaults.

Include the proto files that own referenced types in `paths`, or mark their namespaces as `external`. The generator resolves all selected declarations before rendering, so input order does not matter and files can share a protobuf package or reference one another. Unresolved non-external types are reported instead of generating undefined interfaces.

By default, output is flat: `path/to/message.proto` generates `message.interface.ts`. Set `src` to preserve directories relative to your proto root:

```ts
export default {
  src: './.proto',
  paths: ['./.proto/**/*.proto'],
  output: './protobufTypings',
};
```

`src` defines the root for the output layout, `paths` selects input files, and `output` chooses the destination. Setting `src` alone does not select any files; you must also set `paths`.

```text
.proto/test.proto     → protobufTypings/test.interface.ts
.proto/abc/test.proto → protobufTypings/abc/test.interface.ts
```

The two files can share a basename because their directories are preserved. Imports between generated files use the appropriate relative paths: `./abc/test.interface` from the root file, or `../test.interface` from the nested file.

`src`, `paths`, and `output` are resolved from the CLI working directory; `paths` is still used to select inputs and is not relative to `src`. Every selected file must be inside `src`. Omitting `src` keeps the flat layout. Duplicate output paths and selected files outside `src` are rejected before generated source files are replaced.

The same directory structure is preserved under a monorepo package's `src` directory. Compiler entries, barrel imports, and package export targets use these nested paths.

# Formatting

Formatters are optional peers, not runtime dependencies of the CLI. When `formatter` is omitted, the CLI detects installed project/workspace packages in this order:

1. Biome (`@biomejs/biome`)
2. Oxc's formatter (`oxfmt`)
3. Prettier (`prettier`)

If none are installed, generation continues without formatting. The CLI does not use its own development dependencies or globally installed formatters.

To explicitly select an engine, set `formatter` at the top level of `grpc-cli.ts`:

```ts
export default {
  paths: ['./proto/**/*.proto'],
  formatter: {
    engine: 'oxfmt', // or 'biome' or 'prettier'
  },
};
```

Install your preferred formatter as a project devDependency, for example:

```sh
pnpm add -D oxfmt
```

The selected formatter searches for project configuration using each generated file's path. Biome supports `biome.json` and `biome.jsonc`, including `extends` and per-file overrides. Prettier uses its native config resolution, including `.prettierrc`, `prettier.config.*`, `package.json`, overrides, and EditorConfig. Oxfmt uses its native config discovery for `.oxfmtrc.json`, `.oxfmtrc.jsonc`, `oxfmt.config.ts`, and `oxfmt.config.mts`, including per-file overrides.

Only the selected engine's config applies. An explicit selection overrides automatic priority; if that engine is not installed, formatting is skipped. Invalid configurations or formatting errors from an installed engine are reported rather than silently trying another engine.

When an engine is installed but has no configuration, all three engines use the existing style: two-space indentation, an 80-column line width, single quotes (including JSX), semicolons, trailing commas where supported, and parentheses around arrow parameters. JSON uses double quotes and no trailing commas. The engines can differ in layout while following these settings.

Formatting applies to typings, barrel files, compiler configs, and generated JSON files. Existing formatter configuration is never rewritten.

# Monorepo packages

Set `monorepo.compiler.engine` to `'tsup'` or `'tsdown'` to generate a build configuration:

```ts
import type { IConfigProps } from '@grpc.ts/cli';

export default {
  paths: ['./proto/**/*.proto'],
  monorepo: {
    packageName: 'protobuf-typings',
    workspacePath: './packages',
    multiEntries: true,
    compiler: {
      engine: 'tsdown',
      options: {
        outDir: 'dist',
      },
    },
  },
} satisfies IConfigProps;
```

With `multiEntries: true`, each protobuf package name becomes an export path and must belong to a single input file. Duplicate package export paths are rejected. Existing unrelated `scripts` and `devDependencies` entries are preserved when updating the generated manifest.

The CLI writes `tsup.config.ts` or `tsdown.config.ts`, adds the selected compiler as a devDependency of the generated package, and sets its `build` script. Install the workspace dependencies, then run the generated package's build. The CLI does not invoke either compiler.

Both compilers are optional peers of the CLI; generation itself does not require them. The public config types reference both compilers' native option types, so strict declaration checking (`skipLibCheck: false`) may require both peers to be installed even when only one engine is selected.

The default build emits CommonJS JavaScript and declarations into `dist`. `compiler.options.outDir` overrides the top-level `buildDir` option, which defaults to `dist`. Entries are managed by the generator. Options are serialized as JSON; functions, plugins, and regular expressions are not supported. If you customize output formats or extensions, adjust the generated package entry points accordingly.

Omit `compiler` to generate a package that points directly to its TypeScript sources.
