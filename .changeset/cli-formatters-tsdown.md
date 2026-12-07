---
"@grpc.ts/cli": minor
---

Add support for Biome, Oxfmt, and Prettier with automatic formatter detection, explicit engine selection, and project configuration discovery. Formatters are now optional peers; install your preferred formatter in the project to format generated files.

Support tsdown alongside tsup for generated monorepo package build configurations. Both compilers are optional peers, and the selected compiler is added to the generated package's devDependencies.

Load TypeScript CLI configuration with jiti, including imports from other TypeScript files, without runtime type-checking.
