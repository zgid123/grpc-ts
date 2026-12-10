# @grpc.ts/cli

## 1.3.0

### Minor Changes

- [#5](https://github.com/zgid123/grpc-ts/pull/5) [`4c9efb7`](https://github.com/zgid123/grpc-ts/commit/4c9efb7f22501dbb13ad24f40599008be0413c34) Thanks [@zgid123](https://github.com/zgid123)! - Add support for Biome, Oxfmt, and Prettier with automatic formatter detection, explicit engine selection, and project configuration discovery. Formatters are now optional peers; install your preferred formatter in the project to format generated files.
  
  Support tsdown alongside tsup for generated monorepo package build configurations. Both compilers are optional peers, and the selected compiler is added to the generated package's devDependencies.
  
  Load TypeScript CLI configuration with jiti, including imports from other TypeScript files, without runtime type-checking.

- [#7](https://github.com/zgid123/grpc-ts/pull/7) [`a8b77c5`](https://github.com/zgid123/grpc-ts/commit/a8b77c54a2a55874d218ce27d2ad348ccd706e48) Thanks [@zgid123](https://github.com/zgid123)! - Add an optional `src` directory to preserve proto subdirectories in generated typings. Relative imports, monorepo compiler entries, and package export targets follow the nested output layout. Omitting `src` keeps flat output.
  
  Resolve declarations before rendering so cross-file types, files sharing a protobuf package, and circular references no longer depend on generation order. Fix missing imports in message-only files and report unresolved types, duplicate output paths, files outside `src`, and duplicate monorepo package export paths instead of hanging or producing invalid output.
  
  Report errors in existing CLI configuration files with a nonzero exit code while retaining defaults for missing configuration files. Preserve unrelated scripts and devDependencies when updating generated package manifests.

- [#8](https://github.com/zgid123/grpc-ts/pull/8) [`07ea468`](https://github.com/zgid123/grpc-ts/commit/07ea468d47814aa47bcbb5d17246f444e3603ecc) Thanks [@zgid123](https://github.com/zgid123)! - Generate typed streaming client methods and their metadata/options overloads. Resolve response message types across packages and deduplicate generated imports and method aliases.

### Patch Changes

- Updated dependencies [[`4c9efb7`](https://github.com/zgid123/grpc-ts/commit/4c9efb7f22501dbb13ad24f40599008be0413c34)]:
  - @grpc.ts/core@1.2.0
