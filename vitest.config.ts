import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';
import { defineConfig } from 'vitest/config';
import brishstack from '../js/packages/compiler/src/vite.ts';

// BrishStack's own packages come from the sibling `../js` checkout until they are on npm. Tests run
// against their sources, so `js` needs `npm ci` but no build. Exact matches: a plain string alias
// would also catch the subpaths.
const source = (path: string) => fileURLToPath(new URL(`../js/packages/${path}`, import.meta.url));
const alias = Object.entries({
  '@brishstack/signals': 'signals/src/index.ts',
  // Tests run with the development warnings on.
  '@brishstack/signals/internal': 'signals/src/internal.dev.ts',
  '@brishstack/js': 'core/src/index.ts',
  '@brishstack/js/internal': 'core/src/internal.ts',
  '@brishstack/js/async': 'core/src/async/index.ts',
  '@brishstack/js/jsx-runtime': 'core/src/jsx-runtime.ts',
  '@brishstack/js/jsx-dev-runtime': 'core/src/jsx-dev-runtime.ts',
  '@brishstack/web': 'web/src/index.ts',
  '@brishstack/web/html': 'web/src/html/index.ts',
  '@brishstack/web/server': 'web/src/server/index.ts',
  '@brishstack/web/hydrate': 'web/src/hydrate.ts',
}).map(([name, path]) => ({ find: new RegExp(`^${name}$`), replacement: source(path) }));
// From this repository's sources too. In `dist` the `imports` of package.json tell.
const own = (path: string) => fileURLToPath(new URL(path, import.meta.url));
alias.push(
  { find: /^#anchor$/, replacement: own('src/anchor.tsx') },
  { find: /^@brishstack\/router\/core$/, replacement: own('src/core/index.ts') },
);

// Three projects:
//   node     logic with no DOM (test/**/*.test.ts);
//   dom      components under happy-dom (test/**/*.test.tsx, and *.dom.test.ts);
//   browser  test/browser/, in real Chromium, Firefox and WebKit, with real keyboard and pointer input.
// `npm test` and `npm run coverage` run node and dom; `npm run test:browser` runs browser
// (once: `npx playwright install chromium firefox webkit`).
export default defineConfig({
  // Compiles the JSX of the test files with the compiler's own plugin.
  plugins: [brishstack()],
  resolve: { alias },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      // Counted over the node, happy-dom and Chromium runs, since much behaviour only a real browser can show.
      // Raised as the code grows: a change that drops coverage fails `npm run coverage`.
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['test/**/*.test.ts'],
          exclude: ['test/browser/**', 'test/**/*.dom.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: ['test/**/*.test.tsx', 'test/**/*.dom.test.ts'],
          exclude: ['test/browser/**'],
          environment: 'happy-dom',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['test/browser/**/*.test.{ts,tsx}'],
          testTimeout: 30_000,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            // Draws a page in Node, for the tests that take it over.
            commands: {
              async serverPage({ project }: { project: TestProject }, address: string) {
                const app = await project.vite.ssrLoadModule('/test/browser/hydrate-app.tsx');
                return app.draw(address);
              },
            },
            instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
          },
        },
      },
    ],
  },
});
