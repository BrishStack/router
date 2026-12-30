// The apps of the guides `react.md`, `preact.md`, `vue.md`, `solid.md`, `svelte.md` and `angular.md`, as a reader would start them: the first one, which the
// home page of the site shows too, and the one that loads data.
import '@angular/compiler';
import { bootstrapApplication } from '@angular/platform-browser';
import { render } from '@solidjs/web';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createElement as createPreact, render as renderPreact } from 'preact';
import { createComponent } from 'solid-js';
import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from 'vue';
import { createComponent as createBrish } from '@brishstack/js';
import { render as draw } from '@brishstack/web';
import { App as BrishApp } from '../../docs/frameworks/first/brishstack.js';
import { App as AngularFirst } from '../../docs/frameworks/first/angular.js';
import { App as AngularApp } from '../../docs/frameworks/angular.js';
import { App as ReactFirst } from '../../docs/frameworks/first/react.js';
import { App as PreactFirst } from '../../docs/frameworks/first/preact.js';
import { App as SolidFirst } from '../../docs/frameworks/first/solid.js';
import SvelteFirst from '../../docs/frameworks/svelte/first/App.svelte';
import VueFirst from '../../docs/frameworks/vue/first/App.vue';
import { App as ReactApp } from '../../docs/frameworks/react.js';
import { App as PreactApp } from '../../docs/frameworks/preact.js';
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

const react = (app: typeof ReactApp) => (host: HTMLElement) => {
  const root = createRoot(host);
  root.render(createElement(app));
  return () => root.unmount();
};
const preact = (app: typeof PreactApp) => (host: HTMLElement) => {
  renderPreact(createPreact(app, null), host);
  return () => renderPreact(null, host);
};
const vue = (app: typeof VueApp) => (host: HTMLElement) => {
  const made = createApp(app);
  made.mount(host);
  return () => made.unmount();
};
const solid = (app: typeof SolidApp) => (host: HTMLElement) => render(() => createComponent(app, {}), host);
const svelte = (app: typeof SvelteApp) => (host: HTMLElement) => {
  const made = mount(app, { target: host });
  return () => void unmount(made);
};
const angular = (app: typeof AngularApp | typeof AngularFirst) => (host: HTMLElement) => {
  host.append(document.createElement('app-root'));
  const made = bootstrapApplication(app);
  return () => void made.then((app) => app.destroy());
};
type Start = (host: HTMLElement) => () => void;

/** Puts the app on a page, and finds what the tests look at. */
function open(begin: Start) {
  history.replaceState(null, '', '/');
  const host = document.body.appendChild(document.createElement('div'));
  stop = begin(host);
  return {
    host,
    heading: () => host.querySelector('h1')?.textContent,
    link: (name: string) => [...host.querySelectorAll('a')].find((a) => a.textContent.trim() === name)!,
  };
}

test.each<[string, Start]>([
  ['BrishStack', (host) => draw(() => createBrish(BrishApp, {}), host)],
  ['React', react(ReactFirst)],
  ['Preact', preact(PreactFirst)],
  ['Vue', vue(VueFirst)],
  ['Solid', solid(SolidFirst)],
  ['Svelte', svelte(SvelteFirst)],
  ['Angular', angular(AngularFirst)],
])('the first app for %s', async (_, begin) => {
  const warned = vi.spyOn(console, 'warn');
  const { heading, link } = open(begin);
  await expect.poll(heading).toBe('Tea, sorted');
  await expect.poll(() => document.title).toBe('Home');
  link('Assam').click();
  await expect.poll(heading).toBe('A cup of assam');
  await expect.poll(() => document.title).toBe('A tea');
  expect([location.pathname, link('Assam').getAttribute('aria-current')]).toEqual(['/teas/assam', 'page']);
  history.back();
  await expect.poll(heading).toBe('Tea, sorted');
  expect(warned.mock.calls).toEqual([]);
});

test.each<[string, Start]>([
  ['React', react(ReactApp)],
  ['Preact', preact(PreactApp)],
  ['Vue', vue(VueApp)],
  ['Solid', solid(SolidApp)],
  ['Svelte', svelte(SvelteApp)],
  ['Angular', angular(AngularApp)],
])('the app of the guide for %s', async (_, begin) => {
  const warned = vi.spyOn(console, 'warn');
  let answers = false;
  vi.spyOn(window, 'fetch').mockImplementation(async (address) =>
    answers
      ? Response.json({ name: `${address}`.split('/').at(-1), origin: 'India' })
      : new Response('', { status: 503 }),
  );
  const { host, heading, link: named } = open(begin);
  await expect.poll(heading).toBe('Tea, sorted');
  await expect.poll(() => document.title).toBe('Home');
  const link = named('Assam');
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
