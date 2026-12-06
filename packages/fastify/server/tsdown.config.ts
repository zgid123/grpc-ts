import { defineConfig } from 'tsdown/config';

export default defineConfig({
  dts: true,
  clean: true,
  outDir: 'lib',
  format: ['esm', 'cjs'],
  platform: 'node',
  fixedExtension: true,
  entry: ['src/index.ts'],
  outputOptions: {
    exports: 'named',
  },
  deps: {
    neverBundle: ['fastify'],
  },
});
