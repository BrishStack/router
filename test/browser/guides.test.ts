// The apps of the guides `react.md`, `vue.md`, `solid.md` and `svelte.md`, as a reader would start them.
import { render } from '@solidjs/web';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createComponent } from 'solid-js';
import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from 'vue';
import { App as ReactApp } from '../../docs/frameworks/react.js';
import { App as SolidApp } from '../../docs/frameworks/solid.js';
import SvelteApp from '../../docs/frameworks/svelte/App.svelte';
import VueApp from '../../docs/frameworks/vue/App.vue';

const start = location.href;
let stop = () => {};
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  document.body.textContent = '';
  history.replaceState(null, '', start);
});

test.each<[string, (host: HTMLElement) => () => void]>([
  [
    'React',
    (host) => {
      const root = createRoot(host);
      root.render(createElement(ReactApp));
      return () => root.unmount();
    },
  ],
  [
    'Vue',
    (host) => {
      const app = createApp(VueApp);
      app.mount(host);
      return () => app.unmount();
    },
  ],
  ['Solid', (host) => render(() => createComponent(SolidApp, {}), host)],
  [
    'Svelte',
    (host) => {
      const app = mount(SvelteApp, { target: host });
      return () => void unmount(app);
    },
  ],
])('the app of the guide for %s', async (_, draw) => {
  const warned = vi.spyOn(console, 'warn');
  let answers = false;
  vi.spyOn(window, 'fetch').mockImplementation(async (address) =>
    answers
      ? Response.json({ name: `${address}`.split('/').at(-1), origin: 'India' })
      : new Response('', { status: 503 }),
  );
  history.replaceState(null, '', '/');
  const host = document.body.appendChild(document.createElement('div'));
  stop = draw(host);
  const heading = () => host.querySelector('h1')?.textContent;
  await expect.poll(heading).toBe('Tea, sorted');
  await expect.poll(() => document.title).toBe('Home');
  const link = [...host.querySelectorAll('a')].find((a) => a.textContent.trim() === 'Assam')!;
  link.click();
  await expect.poll(heading).toBe('That did not work');
  answers = true;
  host.querySelector('button')!.click();
  await expect.poll(heading).toBe('assam');
  expect([host.querySelector('p')!.textContent, document.title, link.getAttribute('aria-current')]).toEqual([
    'From India',
    'assam',
    'page',
  ]);
  expect(warned.mock.calls).toEqual([]);
});
