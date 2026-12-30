// Compiles the adapter for Angular with its own compiler, into `tools/angular/out`. That compiler wants an older
// TypeScript than ours, so it is installed in a folder of its own. `build.mjs` copies the result.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}tools/angular/out`;
const ngc = `${root}tools/angular/node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js`;
const run = (command, args) => {
  const { status } = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
};

if (!existsSync(ngc)) run('npm', ['ci', '--no-audit', '--no-fund', '--prefix', 'tools/angular']);
rmSync(out, { recursive: true, force: true });
run(process.execPath, [ngc, '-p', 'tsconfig.angular.json']);
