#!/usr/bin/env node
// Installs the packed package into empty projects. `/core` must work with nothing beside it; the root entry
// works with the packed `js` packages of the sibling checkout, which must be built. Each of `/react`, `/preact`, `/vue`, `/solid`,
// `/svelte` and `/angular` works with only its own framework there.
//
//   npm run build && npm run check:packed
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
function check(cwd, file, source, entry, jsxImportSource = '@brishstack/js') {
  writeFileSync(join(cwd, file), source);
  if (file.endsWith('.ts')) {
    // It must also end by itself: a timer left behind would keep a server's process alive.
    const run = spawnSync(process.execPath, [file], { cwd, encoding: 'utf8', timeout: 20_000 });
    report(`${entry} runs, and ends`, run.status === 0, run.stderr || `it stopped with ${run.signal}`);
  }
  const compilerOptions = {
    ...{
      noEmit: true,
      strict: true,
      module: 'nodenext',
      target: 'es2022',
      types: existsSync(join(cwd, 'node_modules/@types/node')) ? ['node'] : [],
    },
    ...{ jsx: 'preserve', jsxImportSource },
  };
  writeFileSync(join(cwd, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: [file] }));
  const tsc = process.env.TSC ?? join(root, 'node_modules/.bin/tsc');
  const types = spawnSync(tsc, ['-p', '.'], { cwd, encoding: 'utf8' });
  report(`${entry} has its types`, types.status === 0, types.stdout);
}
try {
  const router = pack(root);
  const { peerDependencies, peerDependenciesMeta, dependencies, devDependencies } = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8'),
  );
  const needed = Object.keys(peerDependencies).filter((name) => !peerDependenciesMeta[name]?.optional);
  needed.push(...Object.keys(dependencies ?? {}));
  report('it needs no other package', !needed.length, needed.join());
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

  // Each framework: what a server draws, `interface Register`, and nothing of the other frameworks.
  const at = (...names) => names.map((name) => `${name}@${devDependencies[name]}`);
  const shop = (
    name,
  ) => `import { createRouter, Link, memory, Outlet, RouterView, route } from '@brishstack/router/${name}';
const make = (Shell: unknown) => createRouter({
  routes: [route('/', { view: Shell, children: [route('/', { view: 'Home' }), route('/o/:id')] })],
  history: memory('/'),
});
declare module '@brishstack/router/${name}' {
  interface Register { router: ReturnType<typeof make> }
}
const expectHtml = (html: string) => {
  const plain = html.replace(/ _hk=\\S+?(?=[ >])|<!--.*?-->/g, '').replace('data-active>', 'data-active="">');
  if (plain !== '<a href="/" aria-current="page" data-active="">A</a>Home') throw new Error(html);
};
`;
  const wrong = `
// @ts-expect-error the param is missing
export const missing = () => LINK({ to: '/o/:id' });
// @ts-expect-error no such path
export const nowhere = () => LINK({ to: '/nope' });
`;
  const frameworks = {
    react: [
      at('react', 'react-dom', '@types/react', '@types/react-dom'),
      `import { createElement as h, Fragment } from 'react';
import { renderToString } from 'react-dom/server';
const router = make(() => h(Fragment, null, h(Link<'/'>, { to: '/' }, 'A'), h(Outlet)));
await router.ready();
expectHtml(renderToString(h(RouterView, { router })));`,
      wrong.replaceAll('LINK', 'Link'),
    ],
    preact: [
      at('preact', 'preact-render-to-string'),
      `import { createElement as h, Fragment } from 'preact/compat';
import { renderToString } from 'preact-render-to-string';
const router = make(() => h(Fragment, null, h(Link<'/'>, { to: '/' }, 'A'), h(Outlet, null)));
await router.ready();
expectHtml(renderToString(h(RouterView, { router })));`,
      wrong.replaceAll('LINK', 'Link'),
    ],
    vue: [
      at('vue', '@vue/server-renderer', '@types/node'),
      `import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
const router = make(() => [h(Link<'/'>, { to: '/' }, () => 'A'), h(Outlet)]);
await router.ready();
expectHtml(await renderToString(createSSRApp({ render: () => h(RouterView, { router }) })));`,
      wrong.replaceAll('LINK', 'new Link'),
    ],
    solid: [
      at('solid-js', '@solidjs/web'),
      `import { createComponent } from 'solid-js';
import { renderToString } from '@solidjs/web';
const router = make(() => [createComponent(Link<'/'>, { to: '/', children: 'A' }), createComponent(Outlet, {})]);
await router.ready();
expectHtml(renderToString(() => createComponent(RouterView, { router })));`,
      wrong.replaceAll('LINK', 'Link'),
    ],
  };
  for (const [name, [packages, source, types]] of Object.entries(frameworks)) {
    const cwd = project(name, [router, ...packages]);
    check(cwd, 'app.ts', shop(name) + source + types, `/${name}`);
  }
  // Angular's compiler checks the templates against our types, and its own links the package as it runs.
  const ofAngular = ['core', 'common', 'compiler', 'platform-browser', 'platform-server'].map(
    (each) => `@angular/${each}`,
  );
  const angular = project('angular', [router, ...at(...ofAngular, 'rxjs')]);
  writeFileSync(
    join(angular, 'app.ts'),
    `import { Component, type Type } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { createRouter, injectRouter, Link, memory, Outlet, Route, Router, RouterView, route } from '@brishstack/router/angular';
const make = (shell: Type<unknown>) => createRouter({
  routes: [route('/', { view: shell, children: [route('/', { view: 'Home' }), route('/o/:id')] })],
  history: memory('/'),
});
declare module '@brishstack/router/angular' {
  interface Register { router: ReturnType<typeof make> }
}
@Component({ selector: 'app-shell', imports: [Link, Outlet], template: '<a bsLink="/">A</a><a bsLink="/o/:id" [params]="{ id: 5 }">B</a><bs-outlet />' })
class Shell { router = injectRouter(); }
@Component({ selector: 'app-root', imports: [RouterView], template: '<bs-router-view [router]="router" />' })
class App { router = make(Shell); }
@Component({ selector: 'app-tags', imports: [Route, Router], template: '<bs-router><bs-route path="/" view="x" /></bs-router>' })
export class Tags {}
const html = await renderApplication(
  (context) => bootstrapApplication(App, { providers: [provideServerRendering()] }, context),
  { document: '<app-root></app-root>', url: '/' },
);
if (!/<a [^>]*href="\\/" aria-current="page" data-active="">A<\\/a>/.test(html) || !html.includes('Home')) throw new Error(html);`,
  );
  const ngc = (files) => {
    const compilerOptions = {
      target: 'es2024',
      module: 'esnext',
      moduleResolution: 'bundler',
      strict: true,
      types: [],
    };
    writeFileSync(
      join(angular, 'tsconfig.json'),
      JSON.stringify({ compilerOptions, angularCompilerOptions: { strictTemplates: true }, files }),
    );
    const bin = join(root, 'tools/angular/node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js');
    return spawnSync(process.execPath, [bin, '-p', '.'], { cwd: angular, encoding: 'utf8' });
  };
  const right = ngc(['app.ts']);
  report('/angular has its types, in templates too', right.status === 0, right.stderr + right.stdout);
  writeFileSync(
    join(angular, 'wrong.ts'),
    `import { Component } from '@angular/core';
import { Link } from '@brishstack/router/angular';
import './app.js';
@Component({ selector: 'app-a', imports: [Link], template: '<a bsLink="/nope">no such path</a>' })
export class A {}
@Component({ selector: 'app-b', imports: [Link], template: '<a bsLink="/o/:id" [params]="{ name: 5 }">another param</a>' })
export class B {}`,
  );
  const wrongs = ngc(['wrong.ts']);
  const found = (wrongs.stderr + wrongs.stdout).match(/wrong\.ts\S*:\S*4\S*:|wrong\.ts\S*:\S*6\S*:/g) ?? [];
  report('/angular finds a wrong link in a template', found.length >= 2, wrongs.stderr + wrongs.stdout);
  writeFileSync(join(angular, 'start.js'), `import '@angular/compiler';\nawait import('./app.js');`);
  const ran = spawnSync(process.execPath, ['start.js'], { cwd: angular, encoding: 'utf8', timeout: 20_000 });
  report('/angular runs, and ends', ran.status === 0, ran.stderr);

  // Svelte's files are compiled by the app: here by Vite, as a server build.
  const svelte = project('svelte', [router, ...at('svelte', 'vite', '@sveltejs/vite-plugin-svelte')]);
  writeFileSync(
    join(svelte, 'Shell.svelte'),
    `<script>import { Link, Outlet } from '@brishstack/router/svelte';</script><Link to="/">A</Link><Outlet />`,
  );
  writeFileSync(
    join(svelte, 'app.js'),
    `import { createRouter, memory, RouterView, route } from '@brishstack/router/svelte';
import { render } from 'svelte/server';
import Shell from './Shell.svelte';
const routes = [route('/', { view: Shell, children: [route('/', { view: 'Home' })] })];
const router = createRouter({ routes, history: memory('/') });
await router.ready();
const { body } = await render(RouterView, { props: { router } });
const plain = body.replace(/<!--.*?-->/g, '');
if (plain !== '<a href="/" aria-current="page" data-active="">A</a>Home') throw new Error(body);`,
  );
  writeFileSync(
    join(svelte, 'vite.config.js'),
    `import { svelte } from '@sveltejs/vite-plugin-svelte';
export default { plugins: [svelte()], logLevel: 'warn', build: { ssr: 'app.js', outDir: 'out' } };`,
  );
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
    cwd: svelte,
    encoding: 'utf8',
  });
  report('/svelte builds, without a warning', built.status === 0 && !built.stderr, built.stderr + built.stdout);
  const drawn = spawnSync(process.execPath, ['out/app.js'], { cwd: svelte, encoding: 'utf8', timeout: 20_000 });
  report('/svelte runs, and ends', drawn.status === 0, drawn.stderr);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
