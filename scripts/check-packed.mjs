#!/usr/bin/env node
// Installs the packed package into empty projects. `/core` must work with nothing beside it; the root entry
// works with the packed `js` packages of the sibling checkout, which must be built.
//
//   npm run build && npm run check:packed
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    // It must also end by itself: a timer left behind would keep a server's process alive.
    const run = spawnSync(process.execPath, [file], { cwd, encoding: 'utf8', timeout: 20_000 });
    report(`${entry} runs, and ends`, run.status === 0, run.stderr || `it stopped with ${run.signal}`);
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
  const { peerDependencies, dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const needed = Object.keys({ ...peerDependencies, ...dependencies });
  report(
    'it needs only BrishStack',
    needed.every((name) => name.startsWith('@brishstack/')),
    needed.join(),
  );
  const alone = project('alone', [router]);
  const installed = readdirSync(join(alone, 'node_modules'), { recursive: true }).filter(
    (name) => !name.startsWith('.'),
  );
  const packages = installed.filter((name) => name.endsWith('package.json'));
  report('it brings no other package', packages.join() === '@brishstack/router/package.json', packages.join());
  const own = readdirSync(join(alone, 'node_modules/@brishstack/router')).sort().join();
  report('it has only the package in it', own === 'LICENSE,README.md,dist,package.json,src', own);
  check(
    alone,
    'app.ts',
    `import { createRouter, memory, route } from '@brishstack/router/core';
const router = createRouter({ routes: [route('/'), route('/o/:id')], history: memory() });
router.go('/o/:id', { params: { id: 5 } });
if (router.state.params.id !== '5') throw new Error('wrong param');`,
    '/core',
  );

  // The server of the guide as it stands there, with what it leaves to the reader.
  const [, guide] = /```ts\n([\s\S]*?)```/.exec(readFileSync(join(root, 'docs/server.md'), 'utf8'));
  writeFileSync(
    join(alone, 'guide.ts'),
    `import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
${guide}
const Order = 'order';
const getOrder = ({ params }) => (params.id === 'dated' ? { at: new Date() } : { id: params.id });
const draw = (matches) => matches.map(({ view, data }) => view + data.id).join();
const escapeHtml = (text) => text;
console.error = () => {};
const server = createServer(answer).listen(0, 'localhost');
await once(server, 'listening');
const codes = [];
for (const path of ['/orders/5', '*', 'http://host/path', '/orders/dated', '/nope', '/orders/5']) {
  const [response] = await once(request({ port: server.address().port, path, agent: false }).end(), 'response');
  response.resume();
  codes.push(response.statusCode);
}
assert.deepEqual(codes, [200, 400, 400, 500, 404, 200]);
server.close();`,
  );
  const served = spawnSync(process.execPath, ['guide.ts'], { cwd: alone, encoding: 'utf8', timeout: 20_000 });
  report('the server of the guide answers all, and ends', served.status === 0, served.stderr);

  const app = project('app', [router, ...['signals', 'core', 'web'].map((name) => pack(join(js, name)))]);
  check(
    app,
    'names.ts',
    `import { createRouter, Link, memory, Outlet, RouterView, route, useRouter } from '@brishstack/router';
for (const part of [Link, Outlet, RouterView, useRouter]) if (typeof part !== 'function') throw new Error('missing');
if (createRouter({ routes: [route('/')], history: memory() }).state.code !== 200) throw new Error('not found');`,
    'the root entry',
  );
  // The compiled package on a server, with no bundler that could compile its JSX again.
  check(
    app,
    'server.ts',
    `import { createRouter, Link, memory, Outlet, pageData, RouterView, route } from '@brishstack/router';
import { createComponent } from '@brishstack/web';
import { renderToString } from '@brishstack/web/server';
const Shell = () => [createComponent(Link, { to: '/', class: 'home', children: 'A & B' }), createComponent(Outlet, {})];
const never = () => new Promise(() => {});
const routes = [
  route('/', { view: Shell, children: [route('/', { view: 'Home', load: () => '</script>' }), route('/slow', { load: never })] }),
];
const router = createRouter({ routes, history: memory('/') });
if ((await router.ready()).code !== 200) throw new Error('wrong code');
if (pageData(router).includes('<')) throw new Error('not safe in a script');
const html = renderToString(() => createComponent(RouterView, { router }));
const plain = html.replace(/ data-h[kt](="\\d+")?|<!--.*?-->/g, '');
if (plain !== '<a href="/" aria-current="page" data-active="" class="home">A &amp; B</a>Home') throw new Error(html);
// The people who asked are gone.
const slow = createRouter({ routes, history: memory('/slow') });
void slow.ready();
slow.stop();`,
    'the root entry on a server',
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
