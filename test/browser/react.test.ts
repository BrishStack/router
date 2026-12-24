import axe from 'axe-core';
import { createElement as h, type ReactNode, StrictMode, startTransition, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRouter, route } from '@brishstack/router/core';
import { Outlet, RouterView, useRouterState } from './react/adapter.js';
import { makeApp } from './react/app.js';

const start = location.href;
const title = document.title;
let stop = () => {};
beforeEach(() => {
  history.pushState(null, '', '/');
  document.title = 'Shop';
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  document.body.textContent = '';
  document.title = title;
  history.replaceState(null, '', start);
  sessionStorage.clear();
});
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));
const focused = () => document.activeElement?.textContent;
const voice = () => document.querySelector('[role=status]')?.textContent;
const text = (selector: string) => document.querySelector(selector)?.textContent;

function mount(app: ReactNode, end: () => void) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  root.render(h(StrictMode, null, app));
  stop = () => {
    root.unmount();
    end();
  };
  return host;
}
async function open(address = '/') {
  history.replaceState(null, '', address);
  const { router, control } = makeApp();
  const host = mount(h(RouterView, { router }), router.stop);
  await expect.poll(() => text('h1')).toBeTruthy();
  await wait();
  const link = (name: string) => [...host.querySelectorAll('a')].find((a) => a.textContent === name)!;
  return { router, control, host, link };
}

test('an ordinary link opens a page with its params, data, title, focus and scroll', async () => {
  const { router, link } = await open();
  expect([document.title, voice(), document.activeElement]).toEqual(['Shop', '', document.body]);
  expect(link('Home').getAttribute('aria-current')).toBe('page');
  window.scrollTo(0, 700);
  await wait();
  // Not by the mouse, which would scroll up to the link first.
  link('Assam').click();
  await expect.poll(focused).toBe('assam');
  expect([text('#tea'), document.title, voice(), window.scrollY]).toEqual([
    'assam, page 2',
    'Tea: assam',
    'Tea: assam',
    0,
  ]);
  expect([link('Home'), link('Assam')].map((a) => a.getAttribute('aria-current'))).toEqual([null, 'page']);
  expect((await axe.run(document.body)).violations.map((v) => v.id)).toEqual([]);
  router.back();
  await expect.poll(focused).toBe('Home');
  await expect.poll(() => window.scrollY).toBe(700);
});

test('what stays keeps what was typed in it, and a view stays while only its params change', async () => {
  const { router, host, control } = await open('/teas/mint');
  const note = host.querySelector('input')!;
  await userEvent.type(note, 'milk');
  const button = host.querySelector('button')!;
  await userEvent.click(button);
  expect(button.textContent).toBe('1 cups');
  const opened = control.opened;
  router.go('/teas/:id', { params: { id: 'assam' } });
  await expect.poll(() => text('h1')).toBe('assam');
  expect([host.querySelector('button') === button, button.textContent, control.opened]).toEqual([
    true,
    '1 cups',
    opened,
  ]);
  router.go('/');
  await expect.poll(() => text('h1')).toBe('Home');
  expect([host.querySelector('input') === note, note.value]).toEqual([true, 'milk']);
});

test('a slow page: the old one stays, then the pending view, then the page', async () => {
  const { router, host } = await open();
  const seen: string[] = [];
  const watcher = new MutationObserver(() => {
    const now = `${text('h1')}, ${text('#status')}`;
    if (seen.at(-1) !== now) seen.push(now);
  });
  watcher.observe(host, { subtree: true, childList: true, characterData: true });
  router.go('/slow');
  await router.ready();
  await wait();
  watcher.disconnect();
  expect(seen).toEqual(['Home, loading', 'One moment…, loading', 'Slow, idle']);
  expect([focused(), voice()]).toEqual(['Slow', 'Slow']);
});

test('someone who moves on never sees the late page', async () => {
  const { router } = await open();
  router.go('/slow');
  await wait(20);
  router.go('/teas/:id', { params: { id: 'mint' } });
  await wait(500);
  expect([text('h1'), location.pathname]).toEqual(['mint', '/teas/mint']);
});

test('errors: a failed load, one while drawing, a page that is not there, and a redirect', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { router, control, host } = await open();
  router.go('/bad');
  await expect.poll(focused).toBe('That did not work');
  expect(text('#why')).toBe('Error: no answer');
  control.fails = false;
  await userEvent.click(host.querySelector('button')!);
  await expect.poll(focused).toBe('Good again');
  expect(voice()).toBe('Good again');
  expect(logged).not.toHaveBeenCalled();

  router.go('/drawing');
  await expect.poll(focused).toBe('That did not work');
  expect([text('#why'), text('#status')]).toEqual(['Error: cannot draw', 'idle']);
  // It still cannot be drawn, and then it can.
  await userEvent.click(host.querySelector('button')!);
  await wait();
  expect(text('h1')).toBe('That did not work');
  control.cannotDraw = false;
  await userEvent.click(host.querySelector('button')!);
  await expect.poll(focused).toBe('Drawn');

  router.go('/teas/:id', { params: { id: 'coffee' } });
  await expect.poll(focused).toBe('Not found');
  expect([router.state.code, host.querySelectorAll('nav').length]).toEqual([404, 1]);
  router.go('/old');
  await expect.poll(focused).toBe('Home');
  expect(location.pathname).toBe('/');
});

test('Back from a form asks, and what was typed stays', async () => {
  const { control, host, link } = await open();
  await userEvent.click(link('Mint'));
  await expect.poll(focused).toBe('mint');
  await userEvent.click(link('Form'));
  await expect.poll(focused).toBe('Form');
  const input = host.querySelector<HTMLInputElement>('#address')!;
  await userEvent.type(input, 'Station');
  history.back();
  await expect.poll(() => control.asked).toEqual(['/teas/mint']);
  await wait();
  expect([host.querySelector('#address') === input, input.value, location.pathname]).toEqual([
    true,
    'Station',
    '/form',
  ]);
  control.leave = true;
  history.back();
  await expect.poll(focused).toBe('mint');
  expect(location.pathname).toBe('/teas/mint');
});

test('never two versions of the state at once, also while React draws something else in pieces', async () => {
  let more = (_: number) => {};
  let drawn = 0;
  const Reader = () => {
    const { location, params } = useRouterState();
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
  const host = mount(h(RouterView, { router }), router.stop);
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

test('when the app goes away nothing of it stays', async () => {
  await open();
  stop();
  stop = () => {};
  await wait();
  expect([voice(), history.scrollRestoration]).toEqual([undefined, 'auto']);
  const a = document.body.appendChild(document.createElement('a'));
  a.href = '/teas/mint';
  // The browser would go there now, so this stops it after everyone has seen the click.
  let taken = true;
  window.addEventListener(
    'click',
    (event) => {
      taken = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  a.click();
  expect(taken).toBe(false);
});

test('a view can be a component that React keeps as an object, such as `memo()`, or nothing', async () => {
  const { router } = await open('/kept');
  expect(text('h1')).toBe('Kept');
  router.visit('/nothing');
  await expect.poll(() => text('main')).toBe('');
  expect(text('#status')).toBe('idle');
});
