import { defineConfig } from 'vite';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

// Tests compile the browser SDK from source (see the alias below), and that
// source reads the version its own vite config defines from its package.json.
const browserPkg = JSON.parse(
  readFileSync(resolve(__dirname, '../browser-sdk/package.json'), 'utf-8'),
) as { version: string };

export default defineConfig({
  define: {
    __SDK_VERSION__: JSON.stringify(browserPkg.version),
  },
  plugins: [
    dts({
      // See openfeature-web's config: api-extractor must use the TypeScript it
      // bundles, because the workspace's TS7 ships no lib .d.ts files.
      bundleTypes: { invokeOptions: { typescriptCompilerFolder: undefined } },
      outDir: 'dist',
    }),
  ],
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => `index.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rolldownOptions: {
      external: ['@featureflip/browser'],
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    // Test-only, as in react-sdk: a resolve.alias would leak into the .d.ts files.
    alias: {
      '@featureflip/browser': resolve(__dirname, '../browser-sdk/src'),
    },
  },
});
