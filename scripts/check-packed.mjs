#!/usr/bin/env node
// Installs the packed package into empty projects. `/core` must work with nothing beside it; the root entry
// works with the packed `js` packages of the sibling checkout, which must be built.
//
//   npm run build && npm run check:packed
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'brishstack-router-packed-'));
const js = join(root, '../js/packages');
function report(label, passed, detail) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
  if (passed) return;
  console.error(detail);
  process.exitCode = 1;
}
/** An empty project with these packages in it. */
function project(name, packages) {
  const cwd = join(temp, name);
  mkdirSync(cwd);
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name, private: true, type: 'module' }));
  execFileSync('npm', ['install', '--no-audit', '--no-fund', ...packages], { cwd, stdio: 'pipe' });
  return cwd;
}
function pack(folder) {
  const out = execFileSync('npm', ['pack', '--json', '--pack-destination', temp], { cwd: folder, encoding: 'utf8' });
  return join(temp, Object.values(JSON.parse(out))[0].filename);
}
function check(cwd, file, source, entry) {
  writeFileSync(join(cwd, file), source);
  if (file.endsWith('.ts')) {
    const run = spawnSync(process.execPath, [file], { cwd, encoding: 'utf8' });
    report(`${entry} runs`, run.status === 0, run.stderr);
  }
  const compilerOptions = {
    ...{ noEmit: true, strict: true, module: 'nodenext', target: 'es2022', types: [] },
    ...{ jsx: 'preserve', jsxImportSource: '@brishstack/js' },
  };
  writeFileSync(join(cwd, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: [file] }));
  const tsc = process.env.TSC ?? join(root, 'node_modules/.bin/tsc');
  const types = spawnSync(tsc, ['-p', '.'], { cwd, encoding: 'utf8' });
  report(`${entry} has its types`, types.status === 0, types.stdout);
}
try {
  const router = pack(root);
  const alone = project('alone', [router]);
  const installed = readdirSync(join(alone, 'node_modules/@brishstack'));
  report('it brings no other package', installed.join() === 'router', installed.join());
  check(
    alone,
    'app.ts',
    `import { createRouter, memory, route } from '@brishstack/router/core';
const router = createRouter({ routes: [route('/'), route('/o/:id')], history: memory() });
router.go('/o/:id', { params: { id: 5 } });
if (router.state.params.id !== '5') throw new Error('wrong param');`,
    '/core',
  );

  const app = project('app', [router, ...['signals', 'core', 'web'].map((name) => pack(join(js, name)))]);
  check(
    app,
    'names.ts',
    `import { createRouter, Link, memory, Outlet, RouterView, route, useRouter } from '@brishstack/router';
for (const part of [Link, Outlet, RouterView, useRouter]) if (typeof part !== 'function') throw new Error('missing');
if (!createRouter({ routes: [route('/')], history: memory() }).state.found) throw new Error('not found');`,
    'the root entry',
  );
  // An app that tells the package its routes, under the name it really has.
  check(
    app,
    'app.tsx',
    `import { createRouter, Link, RouterView, route } from '@brishstack/router';
import { render } from '@brishstack/web';
declare module '@brishstack/router' {
  interface Register { router: typeof router }
}
const Home = () => <Link to="/o/:id" params={{ id: 5 }}>Five</Link>;
const router = createRouter({ routes: [route('/', { view: Home }), route('/o/:id')] });
render(() => <RouterView router={router} />, document.body);
// @ts-expect-error the param is missing
export const missing = () => <Link to="/o/:id" />;
// @ts-expect-error no such path
export const nowhere = () => <Link to="/nope" />;`,
    'interface Register',
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
