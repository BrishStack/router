// The size of each entry point: its dist file bundled and minified with the BrishStack peers left
// out, then gzipped (level 9). Each entry has a budget in size-budget.json; one over it fails.
//
//   npm run build && npm run size
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const budgets = JSON.parse(readFileSync(new URL('../size-budget.json', import.meta.url), 'utf8'));
for (const [name, budget] of Object.entries(budgets)) {
  const { outputFiles } = await build({
    entryPoints: [name === '.' ? 'dist/index.js' : `dist/${name}/index.js`],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'neutral',
    external: ['@brishstack/*'],
    write: false,
    outfile: 'out.js',
  });
  const size = gzipSync(outputFiles[0].contents, { level: 9 }).length;
  if (size > budget) process.exitCode = 1;
  console.log(`${name}: ${size} B gzip, budget ${budget} B: ${size > budget ? 'FAIL' : 'PASS'}`);
}
