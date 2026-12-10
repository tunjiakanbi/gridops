import { defineConfig } from 'tsup';

// Builds a browser bundle (window.GridOpsSDK) that sample plugins load with a plain
// <script> tag. Classic scripts avoid CORS, which module scripts would need inside an
// opaque-origin sandboxed iframe.
export default defineConfig({
  entry: { 'gridops-sdk': 'src/index.ts' },
  format: ['iife'],
  globalName: 'GridOpsSDK',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  sourcemap: true,
  outDir: '../../apps/web/public/plugins/sdk',
  outExtension: () => ({ js: '.js' }),
  clean: true,
});
