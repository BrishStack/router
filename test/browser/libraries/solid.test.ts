import { afterEach, beforeEach, expect, vi } from 'vitest';
import { solid } from './shop/solid.js';
import { testShop } from './shop/tests.js';

// Solid tells in the console what it would not do.
let warned: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warned = vi.spyOn(console, 'warn');
});
afterEach(({ task }) => {
  if (!/^errors|something else/.test(task.name)) expect(warned.mock.calls).toEqual([]);
});
testShop('solid', solid);
