// Fills `dist` after `tsc` has put the types there: our own compiler makes the JavaScript, but the files of Svelte are for
// the app's to compile, and those of Angular come from its own.
import { copyFileSync, cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runCli } from '../node_modules/@brishstack/compiler/dist/cli.js';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const { name } of readdirSync(`${root}src`, { withFileTypes: true })) {
  if (name === 'angular') continue;
  const out = name.includes('.') ? 'dist' : `dist/${name}`;
  if (await runCli([`src/${name}`, '--out-dir', out], { cwd: root })) process.exit(1);
}

for (const name of readdirSync(`${root}src/svelte`).filter((each) => each.endsWith('.svelte')))
  copyFileSync(`${root}src/svelte/${name}`, `${root}dist/svelte/${name}`);

await import('./ngc.mjs');
const dist = `${root}dist/angular`;
rmSync(dist, { recursive: true, force: true });
cpSync(`${root}tools/angular/out/src/angular`, dist, { recursive: true });
for (const file of readdirSync(dist)) {
  const text = readFileSync(`${dist}/${file}`, 'utf8');
  if (file.endsWith('.map')) {
    const sources = [`../../src/angular/${file.replace(/(\.d\.ts|\.js)\.map$/, '.ts')}`];
    writeFileSync(`${dist}/${file}`, JSON.stringify({ ...JSON.parse(text), sources }));
    continue;
  }
  // It leaves the `.js` out where it writes an import by itself, and Node and webpack want it.
  writeFileSync(`${dist}/${file}`, text.replace(/(from |import\()(["'])(\.[^"']*?)(?:\.js)?\2/g, '$1$2$3.js$2'));
}
