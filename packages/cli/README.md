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

The CLI writes `tsup.config.ts` or `tsdown.config.ts`, adds the selected compiler as a devDependency of the generated package, and sets its `build` script. Install the workspace dependencies, then run the generated package's build. The CLI does not invoke either compiler.

Both compilers are optional peers of the CLI; generation itself does not require them. The public config types reference both compilers' native option types, so strict declaration checking (`skipLibCheck: false`) may require both peers to be installed even when only one engine is selected.

The default build emits CommonJS JavaScript and declarations into `dist`. `compiler.options.outDir` overrides the top-level `buildDir` option, which defaults to `dist`. Entries are managed by the generator. Options are serialized as JSON; functions, plugins, and regular expressions are not supported. If you customize output formats or extensions, adjust the generated package entry points accordingly.

Omit `compiler` to generate a package that points directly to its TypeScript sources.
