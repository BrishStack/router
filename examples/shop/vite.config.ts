import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';
import tests from '../../vitest.config.ts';

// The same plugins and sibling sources as the tests: `npm run sample`. An app of your own only needs
// `plugins: [brishstack()]` from `@brishstack/compiler/vite`.
const router = {
  find: /^@brishstack\/router$/,
  replacement: fileURLToPath(new URL('../../src/libraries/brishstack/index.ts', import.meta.url)),
};
export default mergeConfig(
  { resolve: tests.resolve, plugins: tests.plugins },
  { root: import.meta.dirname, resolve: { alias: [router] } },
);
