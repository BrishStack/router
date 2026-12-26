import { describe, expect, it } from 'vitest';
// @ts-expect-error a script without types
import { readInfo } from '../scripts/guide-info.mjs';

const nothing = { file: undefined, from: undefined, check: true, removed: new Set(), unknown: [] };

describe('the words after a code block', () => {
  it.each([
    ['', { language: '' }],
    ['ts', { language: 'ts' }],
    ['ts test/a.ts', { language: 'ts', file: 'test/a.ts' }],
    ['tsx live', { language: 'tsx' }],
    ['tsx live=frame height=300 card.tsx', { language: 'tsx', file: 'card.tsx' }],
    ['tsx live from=../test/a.tsx', { language: 'tsx', from: '../test/a.tsx' }],
    ['js a/b.js check=no', { language: 'js', file: 'a/b.js', check: false }],
    ['ts mark=1,3-5 add=2 remove=4,6-7 a.ts', { language: 'ts', file: 'a.ts', removed: new Set([4, 6, 7]) }],
    ['sh tab="Yarn 4"', { language: 'sh' }],
    ['ts tab=npm "my file.ts"', { language: 'ts', file: 'my file.ts' }],
    [
      'ts a.ts b.ts {1,3} check=yes mark=x height=big',
      { language: 'ts', file: 'a.ts', unknown: ['b.ts', '{1,3}', 'check=yes', 'mark=x', 'height=big'] },
    ],
  ])('are read as press reads them: %s', (info, expected) => {
    expect(readInfo(info)).toEqual({ ...nothing, ...expected });
  });
});
