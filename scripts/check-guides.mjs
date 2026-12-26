#!/usr/bin/env node
// Checks each example of the README and the guides with TypeScript, against the sources of this repository. What an
// example leaves to the reader is in `guides.ts`. One that names a file of the repository, as in ```ts test/x.ts or
// ```ts from=../test/x.ts, must stand in that file as it is; the checks of that file are then its own. A name without a
// folder is only that of the example. The other words are those of `@brishstack/press`.
//
//   npm run check:guides
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readInfo } from './guide-info.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
// Inside the repository, so that the examples find the packages.
const out = join(root, '.guides');
const problems = [];
let checked = 0;

/** What an example without an import may use: it is a part of a file that has them. */
const OURS = `import { createRouter, Link, memory, Outlet, redirect, RouterView, route, useRouter } from '@brishstack/router';`;

/** Each example with its place, and the lines between the fences. */
function* examples(text) {
  const lines = text.split('\n');
  for (let at = 0; at < lines.length; at++) {
    const [, indent, info] = /^(\s*)```(.*)$/.exec(lines[at]) ?? [];
    if (info === undefined) continue;
    const start = at + 1;
    while (++at < lines.length && !lines[at].trimStart().startsWith('```'));
    const code = lines.slice(start, at).map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line));
    yield { ...readInfo(info.trim()), start, code };
  }
}

rmSync(out, { recursive: true, force: true });
try {
  const guides = ['README.md', ...readdirSync(join(root, 'docs')).map((name) => `docs/${name}`)];
  for (const guide of guides) {
    const folder = join(out, guide);
    mkdirSync(folder, { recursive: true });
    for (const example of examples(readFileSync(join(root, guide), 'utf8'))) {
      const { language, file, from, start, removed } = example;
      const where = `${guide}:${start}`;
      for (const word of example.unknown) problems.push(`${where} has a word that means nothing: "${word}"`);
      const source = from
        ? relative(root, join(root, dirname(guide), from)).replaceAll('\\', '/')
        : file?.includes('/') && file;
      if (source && !existsSync(join(root, source))) problems.push(`${where} names ${source}, which is not there`);
      else if (source) {
        checked++;
        const code = example.code.filter((_, at) => !removed.has(at + 1));
        if (!readFileSync(join(root, source), 'utf8').includes(`${code.join('\n')}\n`))
          problems.push(`${where} is not the same as in ${source}`);
        // For the other examples of this guide that import it.
        if (/\.tsx?$/.test(source))
          writeFileSync(
            join(folder, basename(source)),
            `export * from '../../../${source.replace(/\.tsx?$/, '.js')}';`,
          );
      } else if (!example.check) {
        // As the guide says.
      } else if (language === 'ts' || language === 'tsx') {
        checked++;
        const code = example.code.map((line, at) => (removed.has(at + 1) ? '' : line));
        // One with the name of its file can be imported by the others.
        const name = file?.replace(/\.\w+$/, '') ?? /^\/\/ ([\w-]+)\.\w+/.exec(code[0])?.[1] ?? `line-${start}`;
        const whole = code.some((line) => line.startsWith('import '));
        // The adapter of `any-framework.md` is for React.
        const react = code.some((line) => /from '(react|\.\/adapter)/.test(line));
        const first = react ? '/** @jsxImportSource react */' : whole ? '' : OURS;
        // On the same lines as in the guide, so that TypeScript names the right one.
        writeFileSync(
          join(folder, `${name}.${language}`),
          `${first}${'\n'.repeat(start)}${code.join('\n')}\nexport {};\n`,
        );
      } else if (language !== 'sh' && language !== 'text') problems.push(`${where} cannot be checked: "${language}"`);
    }
  }
  const compilerOptions = {
    ...{ rootDir: '..', noEmit: true, types: ['node'], noUnusedLocals: false, noUnusedParameters: false },
    ...{ jsx: 'preserve', jsxImportSource: '@brishstack/js' },
    paths: {
      '#anchor': ['../src/anchor.tsx'],
      '@brishstack/router': ['../src/index.ts'],
      '@brishstack/router/core': ['../src/core/index.ts'],
    },
  };
  const include = ['**/*', '../scripts/guides.ts'];
  writeFileSync(join(out, 'tsconfig.json'), JSON.stringify({ extends: '../tsconfig.json', compilerOptions, include }));
  const tsc = process.env.TSC ?? join(root, 'node_modules/.bin/tsc');
  const { status, stdout, stderr, error } = spawnSync(tsc, ['-p', out, '--pretty', 'false'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (status !== 0)
    problems.push(error ?? (stdout + stderr).replace(/^\.guides\/(.+\.md)\/[^(]+\((\d+),/gm, '$1:$2 ('));
} finally {
  rmSync(out, { recursive: true, force: true });
}
if (!checked) problems.push('no example was found');
for (const problem of problems) console.error(`FAIL  ${problem}`);
if (problems.length) process.exitCode = 1;
else console.log(`PASS  ${checked} examples`);
