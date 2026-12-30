import { readFileSync } from 'fs';
import { resolve } from 'path';
import { defineConfig } from 'vite';

const packages = resolve(__dirname, '../..');
const versionOf = (name: string): string =>
  JSON.stringify(
    (JSON.parse(readFileSync(resolve(packages, name, 'package.json'), 'utf-8')) as { version: string }).version,
  );

// Builds from source, so the demo and the bundle test never see a stale dist/.
export default defineConfig({
  root: __dirname,
  define: {
    __SDK_VERSION__: versionOf('browser-sdk'),
    __REACT_SDK_VERSION__: versionOf('react-sdk'),
  },
  resolve: {
    alias: {
      '@featureflip/browser': resolve(packages, 'browser-sdk/src/index.ts'),
      '@featureflip/react': resolve(packages, 'react-sdk/src/index.ts'),
      '@featureflip/toolbar': resolve(packages, 'toolbar/src/index.ts'),
    },
  },
});
