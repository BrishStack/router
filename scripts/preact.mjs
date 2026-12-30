// Writes the adapter for Preact, and its test app, from those for React: `preact/compat` has the same functions.
// `--check` only says what is old. Change the React files, then run `npm run preact`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const files = [
  ['src/libraries/react/index.ts', 'src/libraries/preact/index.ts'],
  ['test/browser/libraries/shop/react.ts', 'test/browser/libraries/shop/preact.ts'],
  ['test/libraries/route-types.react.tsx', 'test/libraries/route-types.preact.tsx'],
  ['docs/libraries/react.tsx', 'docs/libraries/preact.tsx'],
  ['docs/libraries/first/react.tsx', 'docs/libraries/first/preact.tsx'],
  ['docs/react.md', 'docs/preact.md'],
];
const changes = [
  [/'react-dom\/client'/g, "'preact/compat/client'"],
  [/'react(-dom)?'/g, "'preact/compat'"],
  [/libraries\/react\//g, 'libraries/preact/'],
  [/@jsxImportSource react/g, '@jsxImportSource preact'],
  [/router\/react'/g, "router/preact'"],
  [/libraries\/((first\/)?)react\.tsx/g, 'libraries/$1preact.tsx'],
  [/react\.md/g, 'preact.md'],
  // The words of the guide.
  [/getElementById\('root'\)/g, "getElementById('app')"],
  [
    /import \{ createRoot \} from 'preact\/compat\/client';\n([\s\S]*?)createRoot\((.*?)\)\.render\((.*?)\);/,
    "import { render } from 'preact';\n$1render($3, $2);",
  ],
  [
    /It needs React 19, and brings nothing else along\./,
    'It needs Preact 11, and brings nothing else along. It uses `preact/compat`, which is a part of Preact.',
  ],
  [/(?<!`)\bReact\b/g, 'Preact'],
  [/`useEffect\(\(\) => router\.block/, '`useEffect` from `preact/hooks`: `useEffect(() => router.block'],
  [/export const react\b/g, 'export const preact'],
  // Preact hands over the event of the browser itself, and its types know more of the class.
  [/event\.nativeEvent/g, 'event'],
  [/static getDerivedStateFromError/g, 'static override getDerivedStateFromError'],
];
const old = [];
for (const [from, to] of files) {
  const text = changes.reduce((text, [a, b]) => text.replace(a, b), readFileSync(from, 'utf8'));
  const about = to.endsWith('.md')
    ? ''
    : `// Written by \`npm run preact\` from \`${from}\`. Change that one.\n${to.startsWith('test/browser/') ? '// @ts-nocheck: `route-types.preact.tsx` looks at the types.\n' : ''}`;
  // What names the JSX has to stand first.
  const jsx = /^\/\*\* @jsx.*\n/.exec(text)?.[0] ?? '';
  const now = jsx + about + text.slice(jsx.length);
  if (existsSync(to) && readFileSync(to, 'utf8') === now) continue;
  old.push(to);
  if (process.argv.includes('--check')) continue;
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, now);
}
if (old.length)
  console.log(`${process.argv.includes('--check') ? 'Old, run `npm run preact`' : 'Written'}: ${old.join(', ')}`);
if (old.length && process.argv.includes('--check')) process.exitCode = 1;
