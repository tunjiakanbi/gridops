import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  // The simulator package ships TypeScript source, so bundle it into the server build.
  noExternal: ['@gridops/sim'],
});
