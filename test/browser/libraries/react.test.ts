import { createElement as h, memo, startTransition, useState } from 'react';
import { afterEach, expect, test } from 'vitest';
import { createRouter, Outlet, RouterView, route, useRouter } from '../../../src/libraries/react/index.js';
import { react, show } from './shop/react.js';
import { testShop } from './shop/tests.js';

testShop('react', react);

const start = location.href;
let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
  history.replaceState(null, '', start);
});
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));

test('never two versions of the state at once, also while React draws something else in pieces', async () => {
  let more = (_: number) => {};
  let drawn = 0;
  const Reader = () => {
    const { location, params } = useRouter().state;
    drawn++;
    // Slow, so that React stops in the middle of the list to let others go first.
    const until = performance.now() + 1;
    while (performance.now() < until);
    return h('i', null, `${location.pathname} ${params.id} `);
  };
  function List({ count }: { count: number }) {
    return Array.from({ length: count }, (_, i) => h(Reader, { key: i }));
  }
  function Shell() {
    const [count, setCount] = useState(5);
    more = setCount;
    return h('div', null, h(Reader), h(List, { count }), h(Outlet), h(Reader));
  }
  const Page = ({ params, data }: { params: { id: string }; data: string }) => h('i', null, `/p/${data} ${params.id} `);
  const router = createRouter({
    routes: [route('/p', { view: Shell, children: [route('/:id', { view: Page, load: ({ params }) => params.id })] })],
  });
  router.go('/p/:id', { params: { id: 0 } });
  const host = document.body.appendChild(document.createElement('div'));
  const end = show(host, h(RouterView, { router }));
  stop = () => {
    end();
    router.stop();
  };
  await expect.poll(() => host.querySelectorAll('i').length).toBe(8);
  const mixed: string[][] = [];
  let looked = 0;
  const watcher = new MutationObserver(() => {
    looked++;
    const versions = new Set([...host.querySelectorAll('i')].map((i) => i.textContent as string));
    if (versions.size > 1) mixed.push([...versions]);
  });
  watcher.observe(host, { subtree: true, childList: true, characterData: true });
  let inTheMiddle = 0;
  for (let id = 1; id <= 8; id++) {
    const before = drawn;
    startTransition(() => more(5 + id * 10));
    await wait(15);
    // Some of the list has been drawn, and nobody has seen it yet.
    if (drawn > before && host.querySelectorAll('i').length < 8 + (id - 1) * 10 + 10) inTheMiddle++;
    router.go('/p/:id', { params: { id } });
    await router.ready();
    await expect.poll(() => host.querySelectorAll('i').length, { timeout: 5000 }).toBe(8 + id * 10);
    await expect.poll(() => host.querySelector('i')?.textContent).toBe(`/p/${id} ${id} `);
  }
  watcher.disconnect();
  expect(mixed).toEqual([]);
  expect(inTheMiddle).toBeGreaterThan(3);
  expect(looked).toBeGreaterThan(8);
});

test('a view can be a component that React keeps as an object, such as `memo()`', async () => {
  const router = createRouter({ routes: [route('/kept', { view: memo(() => h('h1', null, 'Kept')) })] });
  router.go('/kept');
  const host = document.body.appendChild(document.createElement('div'));
  const end = show(host, h(RouterView, { router }));
  stop = () => {
    end();
    router.stop();
  };
  await expect.poll(() => host.textContent).toBe('Kept');
});
