import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('the adapter for Preact is that of React', () => {
  expect(execFileSync(process.execPath, ['scripts/preact.mjs', '--check'], { encoding: 'utf8' })).toBe('');
});
