#!/usr/bin/env node
// Installs the packed package alone into an empty project: `/core` must work with nothing beside it.
//
//   npm run build && npm run check:packed
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'brishstack-router-packed-'));
const app = join(temp, 'app');
function report(label, passed, detail) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
  if (passed) return;
  console.error(detail);
  process.exitCode = 1;
}
try {
  mkdirSync(app);
  execFileSync('npm', ['pack', '--pack-destination', temp], { cwd: root, stdio: 'pipe' });
  const tarball = readdirSync(temp).find((file) => file.endsWith('.tgz'));
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', private: true, type: 'module' }));
  execFileSync('npm', ['install', '--no-audit', '--no-fund', join(temp, tarball)], { cwd: app, stdio: 'pipe' });
  const installed = readdirSync(join(app, 'node_modules/@brishstack'));
  report('it brings no other package', installed.join() === 'router', installed.join());

  writeFileSync(
    join(app, 'app.ts'),
    `import { createRouter, memory, route } from '@brishstack/router/core';
const router = createRouter({ routes: [route('/'), route('/o/:id')], history: memory() });
router.go('/o/:id', { params: { id: 5 } });
if (router.state.params.id !== '5') throw new Error('wrong param');`,
  );
  const run = spawnSync(process.execPath, ['app.ts'], { cwd: app, encoding: 'utf8' });
  report('/core runs', run.status === 0, run.stderr);
  const flags = ['--noEmit', '--strict', '--module', 'nodenext', '--target', 'es2022', '--types', ''];
  const tsc = process.env.TSC ?? join(root, 'node_modules/.bin/tsc');
  const types = spawnSync(tsc, [...flags, 'app.ts'], { cwd: app, encoding: 'utf8' });
  report('/core has its types', types.status === 0, types.stdout);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
