import { afterEach, beforeEach, expect, test } from 'vitest';
import { browser, createRouter, hash as inHash, memory, route } from '../../src/core/index.js';

const routes = [route('/'), route('/o/:id'), route('/f/*path')] as const;
const start = location.href;
let stop = () => {};
beforeEach(() => history.pushState(null, '', start));
afterEach(() => {
  stop();
  history.replaceState(null, '', start);
});

test('normal addresses: the address bar, Back and Forward', async () => {
  history.replaceState(null, '', '/app');
  const router = createRouter({ routes, base: '/app', history: browser() });
  stop = router.stop;
  const seen: string[] = [];
  router.subscribe((state) => seen.push(state.location.href));
  router.go('/o/:id', { params: { id: 'ক/২' }, search: { page: 2 }, hash: 'top' });
  expect(location.pathname + location.search + location.hash).toBe(router.state.location.href);
  expect(router.state.params).toEqual({ id: 'ক/২' });
  expect(router.href('/o/:id', { params: { id: 5 } })).toBe('/app/o/5');
  router.back();
  await expect.poll(() => location.pathname).toBe('/app');
  await expect.poll(() => router.state.location.pathname).toBe('/');
  history.forward();
  await expect.poll(() => router.state.params).toEqual({ id: 'ক/২' });
  expect(seen.length).toBe(3);
  router.stop();
  history.back();
  await expect.poll(() => location.pathname).toBe('/app');
  expect(seen.length).toBe(3);
});

test('addresses after a #: the page stays, typing one by hand works too', async () => {
  const page = location.pathname;
  const router = createRouter({ routes, history: inHash() });
  stop = router.stop;
  expect(router.state.location.pathname).toBe('/');
  router.go('/o/:id', { params: { id: 'a b' }, search: { x: 1 } });
  expect([location.pathname, location.hash]).toEqual([page, '#/o/a%20b?x=1']);
  expect(router.href('/o/:id', { params: { id: 5 } })).toBe('#/o/5');
  location.hash = '#/o/7';
  await expect.poll(() => router.state.params).toEqual({ id: '7' });
  router.back();
  await expect.poll(() => router.state.params).toEqual({ id: 'a b' });
});

test('an address is read as the browser itself reads it, and is never of another site', () => {
  let seed = 11;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const bits = [
    '/',
    '/',
    'o',
    'f',
    '%',
    '%2F',
    '%E0',
    '%2e',
    '..',
    '.',
    '?',
    '#',
    '&',
    'ক',
    ' ',
    '\\',
    ':',
    '@',
    '\t',
    '\n',
    'x',
  ];
  const router = createRouter({ routes, history: memory() });
  let visited = 0;
  for (let i = 0; i < 5000; i++) {
    const address = `/${Array.from({ length: next(9) }, () => bits[next(bits.length)]).join('')}`;
    try {
      router.visit(address);
    } catch {
      continue;
    }
    visited++;
    const { href } = router.state.location;
    const real = new URL(href, 'https://here.example');
    expect(real.origin, address).toBe('https://here.example');
    expect(real.pathname + real.search + real.hash, address).toBe(href);
    // The same page: only a `?` or `#` with nothing after it is dropped.
    const { pathname, search, hash } = new URL(address, 'https://here.example');
    expect(pathname + search + hash, address).toBe(href);
  }
  expect(visited).toBeGreaterThan(2000);
});
