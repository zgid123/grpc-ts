---
'@grpc.ts/cli': minor
---

Add an optional `src` directory to preserve proto subdirectories in generated typings. Relative imports, monorepo compiler entries, and package export targets follow the nested output layout. Omitting `src` keeps flat output.

Resolve declarations before rendering so cross-file types, files sharing a protobuf package, and circular references no longer depend on generation order. Fix missing imports in message-only files and report unresolved types, duplicate output paths, files outside `src`, and duplicate monorepo package export paths instead of hanging or producing invalid output.

Report errors in existing CLI configuration files with a nonzero exit code while retaining defaults for missing configuration files. Preserve unrelated scripts and devDependencies when updating generated package manifests.
