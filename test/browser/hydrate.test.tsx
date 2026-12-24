import { hydrate } from '@brishstack/web/hydrate';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import { App, type draw, loads, makeRouter } from './hydrate-app.js';

declare module 'vitest/browser' {
  interface BrowserCommands {
    serverPage(address: string): ReturnType<typeof draw>;
  }
}

const start = location.href;
const title = document.title;
let stop = () => {};
beforeEach(() => void loads.splice(0));
afterEach(() => {
  stop();
  document.body.textContent = '';
  document.title = title;
  history.replaceState(null, '', start);
  sessionStorage.clear();
});
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));

const sent = new WeakSet<Element>();
/** A page that came from the server, before any script ran. */
async function arrive(address: string) {
  const page = await commands.serverPage(address);
  history.pushState(null, '', address);
  document.title = page.title;
  const host = document.createElement('div');
  host.innerHTML = page.html;
  document.body.append(host);
  for (const element of host.querySelectorAll('*')) sent.add(element);
  return { ...page, host };
}
/** Elements that are not the server's. */
const made = (host: Element) =>
  [...host.querySelectorAll('*')].filter((one) => !sent.has(one)).map((one) => one.localName);
/** What an app does in its first script. */
async function takeOver(host: Element, data: unknown) {
  const router = makeRouter({ data });
  await router.ready();
  // Everything that shows from here on, also for a moment.
  const seen: (string | null)[] = [];
  const watcher = new MutationObserver(() => seen.push(host.textContent));
  watcher.observe(host, { childList: true, subtree: true, characterData: true });
  const dispose = hydrate(() => <App router={router} />, host);
  stop = () => {
    watcher.disconnect();
    dispose();
    router.stop();
  };
  return { router, seen };
}
const note = (host: Element) => host.querySelector<HTMLInputElement>('[name=note]')!;

test('takes the page over: same elements, typed text, focus and scroll stay, and nothing loads', async () => {
  const { host, data } = await arrive('/tea');
  const text = host.textContent;
  await userEvent.fill(note(host), 'for mum');
  host.querySelector<HTMLInputElement>('[name=find]')!.value = 'assam';
  note(host).focus({ preventScroll: true });
  window.scrollTo(0, 500);
  await wait();
  // Not always 500: Firefox may still be on its way to the field that was filled.
  const top = window.scrollY;
  expect(top).toBeGreaterThan(100);
  const { seen } = await takeOver(host, data);
  await wait();
  expect(made(host)).toEqual([]);
  expect([note(host).value, host.querySelector<HTMLInputElement>('[name=find]')!.value]).toEqual(['for mum', 'assam']);
  expect(document.activeElement).toBe(note(host));
  expect(window.scrollY).toBe(top);
  expect([...new Set(seen)]).toEqual([text]);
  expect(loads).toEqual([]);
  expect([document.title, document.querySelector('[role=status]')?.textContent]).toEqual(['All about tea', '']);
});

test('the focus on a link stays, and from there on it is a page like any other', async () => {
  const { host, data } = await arrive('/tea');
  const link = host.querySelector<HTMLElement>('nav a')!;
  link.focus();
  const { router } = await takeOver(host, data);
  await wait();
  expect(document.activeElement).toBe(link);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => document.activeElement?.textContent).toBe('home');
  expect([location.pathname, document.title, loads]).toEqual(['/', 'Shop', ['home']]);
  router.back();
  await expect.poll(() => host.querySelector('h1')?.textContent).toBe('tea');
  expect(loads).toEqual(['home', 'tea']);
});

test('a #section: goes there, but not away from where someone has scrolled to already', async () => {
  const { host, data } = await arrive('/tea');
  history.replaceState(null, '', '/tea#end');
  await takeOver(host, data);
  await wait();
  expect(window.scrollY).toBeGreaterThan(1000);
  stop();
  host.remove();
  window.scrollTo(0, 0);

  const second = await arrive('/tea');
  history.replaceState(null, '', '/tea#end');
  window.scrollTo(0, 300);
  await wait();
  await takeOver(second.host, second.data);
  await wait();
  expect(window.scrollY).toBe(300);
});

test('a page with lazy code is taken over too', async () => {
  const { host, data } = await arrive('/later');
  note(host).value = 'typed';
  await takeOver(host, data);
  await wait();
  expect([made(host), note(host).value, loads]).toEqual([[], 'typed', []]);
});

test('what failed on the server loads again, inside the layout that stays', async () => {
  const { host, data } = await arrive('/breaks');
  expect(host.querySelector('h1')?.textContent).toBe('No kettle');
  const find = host.querySelector<HTMLInputElement>('[name=find]')!;
  find.value = 'assam';
  await takeOver(host, data);
  await wait();
  expect([host.querySelector('h1')?.textContent, find.isConnected, find.value]).toEqual(['better', true, 'assam']);
  expect([loads, document.querySelector('[role=status]')?.textContent]).toEqual([['better'], '']);
});

test.each([
  ['damaged', (data: string) => data.slice(0, -3)],
  ['missing', () => undefined],
  ['for another page', (data: string) => data.replace('"/tea"', '"/other"')],
])('data that is %s: the page loads and ends the same', async (_, change) => {
  const { host, data } = await arrive('/tea');
  const text = host.textContent;
  note(host).value = 'typed';
  await takeOver(host, change(data));
  await wait();
  expect([host.textContent, loads, note(host).value]).toEqual([text, ['shell', 'tea'], 'typed']);
});

test('a page that this browser may not open makes way for another', async () => {
  const { host, data } = await arrive('/members');
  expect(host.textContent).toContain('members');
  await takeOver(host, data);
  await wait();
  expect([location.pathname, host.querySelector('h1')?.textContent, loads]).toEqual(['/tea', 'tea', ['tea']]);
});

test('HTML that is not that of the page is made again', async () => {
  const { host, data } = await arrive('/tea');
  host.querySelector('main')!.innerHTML = '<p>Something else</p>';
  await takeOver(host, data);
  await wait();
  expect([host.querySelector('h1')?.textContent, host.querySelectorAll('nav a').length]).toEqual(['tea', 2]);
});
