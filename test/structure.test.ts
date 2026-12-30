import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('nothing that all libraries share leans on one of them', () => {
  const root = new URL('../src/', import.meta.url).pathname;
  const files = globSync('{core,internal}/**/*', { cwd: root }).filter((file) => /\.\w+$/.test(file));
  expect(files.length).toBeGreaterThan(10);
  for (const file of files) {
    // JSX is always of one library.
    expect(file).toMatch(/\.ts$/);
    for (const [, from = ''] of readFileSync(root + file, 'utf8').matchAll(/(?:from |import\()'([^']+)'/g))
      expect(
        from.startsWith('.') ? !from.includes('/libraries/') : from.startsWith('@brishstack/signals'),
        `${file}: ${from}`,
      ).toBe(true);
  }
});
