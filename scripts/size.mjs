// What an app really loads: some imports from dist, bundled and minified with the frameworks left out,
// then gzipped (level 9). Each line of size-budget.json has a budget; one over it fails.
//
//   npm run build && npm run size
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const { exports } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const budgets = JSON.parse(readFileSync(new URL('../size-budget.json', import.meta.url), 'utf8'));
for (const { from, names, budget } of budgets) {
  const { outputFiles } = await build({
    stdin: {
      contents: `export { ${names} } from '${exports[from].default}'`,
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'neutral',
    conditions: ['browser'],
    // Not the `paths` of this repository, which lead to the sources.
    tsconfigRaw: '{}',
    external: ['@brishstack/*', 'react', 'preact/compat', 'vue', 'solid-js', '@solidjs/web', '@angular/*'],
    write: false,
    outfile: 'out.js',
  });
  const size = gzipSync(outputFiles[0].contents, { level: 9 }).length;
  if (size > budget) process.exitCode = 1;
  console.log(`${from} { ${names} }: ${size} B gzip, budget ${budget} B: ${size > budget ? 'FAIL' : 'PASS'}`);
}
