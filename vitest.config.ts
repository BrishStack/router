import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import solid from '@solidjs/vite-plugin';
import vue from '@vitejs/plugin-vue';
import type { TestProject } from 'vitest/node';
import { createServer, type Plugin, type ViteDevServer } from 'vite';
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
  { find: /^#anchor$/, replacement: own('src/libraries/brishstack/anchor.tsx') },
  { find: /^@brishstack\/router$/, replacement: own('src/libraries/brishstack/index.ts') },
  { find: /^@brishstack\/router\/core$/, replacement: own('src/core/index.ts') },
  {
    find: /^@brishstack\/router\/(react|preact|vue|solid|svelte|angular)$/,
    replacement: own('src/libraries/$1/index.ts'),
  },
);

const SOLID = /\/(shop|libraries|first)\/solid\.tsx$/;
const REACT = /\/(libraries|first)\/p?react\.tsx$/;
const compile = brishstack();
const ours = {
  ...compile,
  transform: ((code, id, options) =>
    SOLID.test(id) || REACT.test(id) ? null : compile.transform(code, id, options)) as typeof compile.transform,
};

const OF_ANGULAR = /\/router\/((?:src\/libraries\/angular\/index|docs\/libraries\/(?:first\/)?angular)\.ts)$/;
let made: Promise<unknown> | undefined;
/** The adapter for Angular as its own compiler makes it: nothing else knows its `input()`. */
const angular: Plugin = {
  name: 'angular',
  enforce: 'pre',
  async load(id) {
    const [, path = ''] = OF_ANGULAR.exec(id) ?? [];
    if (!path) return;
    made ??= promisify(execFile)('node', ['scripts/ngc.mjs'], { cwd: own('.') });
    await made;
    const out = own(`tools/angular/out/${path.replace(/ts$/, 'js')}`);
    const [code, map] = await Promise.all([readFile(out, 'utf8'), readFile(`${out}.map`, 'utf8')]);
    return { code: code.replace(/\n\/\/# sourceMappingURL.*/, ''), map: { ...JSON.parse(map), sources: [id] } };
  },
};

// Solid's own turns `hydratable` off in tests.
const plugins = () => [
  angular,
  ours,
  solid({ include: SOLID, ssr: true, solid: { hydratable: true } }),
  svelte(),
  vue(),
];

/** An ordinary server build: that of the browser tests would load the browser's half of each framework. */
let node: Promise<ViteDevServer> | undefined;
const inNode = () =>
  (node ??= createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    cacheDir: 'node_modules/.vite/shop',
    plugins: plugins(),
    resolve: { alias },
  }));

// Three projects:
//   node     logic with no DOM (test/**/*.test.ts);
//   dom      components under happy-dom (test/**/*.test.tsx, and *.dom.test.ts);
//   browser  test/browser/, in real Chromium, Firefox and WebKit, with real keyboard and pointer input.
// `npm test` and `npm run coverage` run node and dom; `npm run test:browser` runs browser
// (once: `npx playwright install chromium firefox webkit`).
export default defineConfig({
  // Compiles the JSX of the test files with the compiler's own plugin, and that of Solid, Svelte and Vue with theirs.
  plugins: plugins(),
  resolve: { alias },
  // Found one after the other while tests run, there would be two copies of Preact.
  optimizeDeps: {
    include: [
      'preact',
      'preact/compat',
      'preact/compat/client',
      'preact/jsx-dev-runtime',
      '@angular/compiler',
      '@angular/core',
      '@angular/common',
      '@angular/platform-browser',
    ],
  },
  // Vue asks every app to say these.
  define: {
    __VUE_OPTIONS_API__: true,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
  },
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
          setupFiles: ['test/browser/safari-limit.ts'],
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
              async shopPage(_: unknown, framework: string, address: string) {
                const shop = await (await inNode()).ssrLoadModule('/test/browser/libraries/shop/server.ts');
                return shop.draw(framework, address);
              },
            },
            instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
          },
        },
      },
    ],
  },
});
