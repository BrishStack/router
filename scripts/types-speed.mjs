#!/usr/bin/env node
// How much work the typed paths give TypeScript: an app with 200 nested routes and 400 checked calls.
// It counts type instantiations, which are the same on every computer, and not seconds.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LIMIT = 150_000;
const root = fileURLToPath(new URL('..', import.meta.url));
const folder = `${root}.types-speed`;
const paths = [];
// 10 areas, each with 4 lists, each with 4 deeper pages: 10 * (1 + 4 * 5) = 210 routes.
const areas = Array.from({ length: 10 }, (_, a) => {
  paths.push([`/area${a}/:shop`, 'params: { shop: 1 }']);
  const lists = Array.from({ length: 4 }, (_, l) => {
    const list = `/area${a}/:shop/list${l}`;
    paths.push([list, 'params: { shop: 1 }, search: { page: 2 }']);
    const pages = Array.from({ length: 4 }, (_, p) => {
      paths.push([`${list}/:id/page${p}/:tab?`, "params: { shop: 1, id: 'x' }, search: { page: 2 }"]);
      return `route('/:id/page${p}/:tab?', { view: 1 })`;
    });
    return `route('/list${l}', { search: (q) => ({ page: Number(q.get('page')) }), load: ({ search }) => ({ name: String(search.page) }), title: (list) => list.name, children: [${pages}] })`;
  });
  return `route('/area${a}/:shop', { children: [${lists}] })`;
});
const calls = paths.map(
  ([path, options]) =>
    `router.go('${path}', { ${options} });\n// @ts-expect-error a param is missing\nrouter.go('${path}');`,
);
const source = `import { createRouter, route } from '../src/core/index.js';
const router = createRouter({ routes: [\n${areas.join(',\n')}\n] });
${calls.join('\n')}
// @ts-expect-error no such path
router.go('/area0/:shop/nope', { params: { shop: 1 } });
`;
try {
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/app.ts`, source);
  writeFileSync(
    `${folder}/tsconfig.json`,
    JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { rootDir: '..' }, include: ['app.ts'] }),
  );
  const tsc = process.env.TSC ?? `${root}node_modules/.bin/tsc`;
  const { stdout, status } = spawnSync(tsc, ['-p', folder, '--extendedDiagnostics'], { encoding: 'utf8' });
  const count = Number(/Instantiations:\s+(\d+)/.exec(stdout)?.[1]);
  console.log(`${paths.length} routes, ${calls.length * 2} calls: ${count} instantiations, limit ${LIMIT}`);
  console.log(/Check time:.*/.exec(stdout)?.[0] ?? '');
  if (status !== 0 || !(count <= LIMIT)) {
    console.error(stdout.slice(0, 3000));
    process.exitCode = 1;
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
