// Fills `dist` after `tsc` has put the types there: our own compiler makes the JavaScript, but the files of Svelte are for
// the app's to compile, and those of Angular come from its own.
import { copyFileSync, cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runCli } from '../node_modules/@brishstack/compiler/dist/cli.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const libraries = readdirSync(`${root}src/libraries`).filter((name) => name !== 'angular');
for (const folder of ['core', 'internal', ...libraries.map((name) => `libraries/${name}`)])
  if (await runCli([`src/${folder}`, '--out-dir', `dist/${folder}`], { cwd: root })) process.exit(1);

for (const name of readdirSync(`${root}src/libraries/svelte`).filter((each) => each.endsWith('.svelte')))
  copyFileSync(`${root}src/libraries/svelte/${name}`, `${root}dist/libraries/svelte/${name}`);

await import('./ngc.mjs');
const dist = `${root}dist/libraries/angular`;
rmSync(dist, { recursive: true, force: true });
cpSync(`${root}tools/angular/out/src/libraries/angular`, dist, { recursive: true });
for (const file of readdirSync(dist)) {
  const text = readFileSync(`${dist}/${file}`, 'utf8');
  if (file.endsWith('.map')) {
    const sources = [`../../../src/libraries/angular/${file.replace(/(\.d\.ts|\.js)\.map$/, '.ts')}`];
    writeFileSync(`${dist}/${file}`, JSON.stringify({ ...JSON.parse(text), sources }));
    continue;
  }
  // It leaves the `.js` out where it writes an import by itself, and Node and webpack want it.
  writeFileSync(`${dist}/${file}`, text.replace(/(from |import\()(["'])(\.[^"']*?)(?:\.js)?\2/g, '$1$2$3.js$2'));
}
