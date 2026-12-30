import { afterEach, beforeEach, expect, vi } from 'vitest';
import { svelte } from './shop/svelte.js';
import { testShop } from './shop/tests.js';

// Svelte tells in the console what it would not do.
let warned: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warned = vi.spyOn(console, 'warn');
});
afterEach(({ task }) => {
  if (!task.name.startsWith('errors')) expect(warned.mock.calls).toEqual([]);
});
testShop('svelte', svelte);
