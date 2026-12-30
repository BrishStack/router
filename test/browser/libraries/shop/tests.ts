// What a router must do in every framework, in a real browser.
import axe from 'axe-core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import { type Framework, makeControl, makeShop } from './shop.js';

const start = location.href;
const title = document.title;
let stop = () => {};
beforeEach(() => {
  history.pushState(null, '', '/');
  document.title = 'Shop';
});
afterEach(async () => {
  stop();
  stop = () => {};
  vi.restoreAllMocks();
  // A router of `<Router>` may stop a moment later.
  await wait(5);
  document.body.textContent = '';
  document.title = title;
  history.replaceState(null, '', start);
  sessionStorage.clear();
});
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));
const focused = () => document.activeElement?.textContent;
const voice = () => document.querySelector('[role=status]')?.textContent;
const text = (selector: string) => document.querySelector(selector)?.textContent;
const place = () => document.body.appendChild(document.createElement('div'));
const linkIn = (host: HTMLElement) => (name: string) =>
  [...host.querySelectorAll('a')].find((a) => a.textContent.trim() === name)!;

declare module 'vitest/browser' {
  interface BrowserCommands {
    shopPage(framework: string, address: string): Promise<{ html: string; data: string; code: number; head: string }>;
  }
}

export function testShop(name: string, framework: Framework): void {
  async function open(address = '/') {
    history.replaceState(null, '', address);
    const control = makeControl();
    const router = makeShop(framework.views(control), control);
    const host = place();
    const end = framework.mount(host, router);
    stop = () => {
      end();
      router.stop();
    };
    await expect.poll(() => text('h1')).toBeTruthy();
    await wait();
    return { router, control, host, link: linkIn(host) };
  }

  test('a link opens a page with its params, data, title, focus and scroll', async () => {
    const { router, link } = await open();
    expect([document.title, voice(), document.activeElement]).toEqual(['Shop', '', document.body]);
    expect([link('Home').getAttribute('aria-current'), link('Home').hasAttribute('data-active')]).toEqual([
      'page',
      true,
    ]);
    expect([link('Assam').getAttribute('href'), link('Assam').className]).toEqual(['/teas/assam?page=2', 'assam']);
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

  test('a link leaves to the browser what is not a plain click, and a handler can stop it', async () => {
    const { link } = await open();
    link('Stopped').click();
    await wait();
    expect(location.pathname).toBe('/');
    let ours: boolean | undefined;
    window.addEventListener(
      'click',
      (event) => {
        ours = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    link('Mint').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    await wait();
    expect([ours, location.pathname]).toEqual([false, '/']);
  });

  test('what stays keeps what was typed in it, and a view stays while only its params change', async () => {
    const { router, host, control } = await open('/teas/mint');
    const note = host.querySelector('input')!;
    await userEvent.type(note, 'milk');
    const button = host.querySelector('button')!;
    await userEvent.click(button);
    await expect.poll(() => button.textContent).toBe('1 cups');
    const opened = control.opened;
    router.go('/teas/:id', { params: { id: 'assam' } });
    await expect.poll(() => text('h1')).toBe('assam');
    expect(text('#tea')).toBe('assam, page 1');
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
    vi.spyOn(console, 'warn').mockImplementation(() => {});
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
    expect([text('#why'), text('#status'), host.querySelectorAll('nav').length]).toEqual([
      'Error: cannot draw',
      'idle',
      1,
    ]);
    // It still cannot be drawn, and then it can.
    await userEvent.click(host.querySelector('button')!);
    await wait();
    expect(text('h1')).toBe('That did not work');
    control.cannotDraw = false;
    await userEvent.click(host.querySelector('button')!);
    await expect.poll(focused).toBe('Drawn');

    // One that failed while drawing makes way for another page.
    control.cannotDraw = true;
    router.go('/');
    await expect.poll(() => text('h1')).toBe('Home');
    router.go('/drawing');
    await expect.poll(() => text('h1')).toBe('That did not work');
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

  test('a view can be nothing, only words, or left out', async () => {
    const { router } = await open();
    router.go('/words');
    await expect.poll(() => text('main')!.trim()).toBe('only words');
    router.go('/nothing');
    await expect.poll(() => text('main')!.trim()).toBe('');
    router.go('/holds');
    await expect.poll(() => text('main h1')).toBe('Slow');
  });

  test('when the app goes away nothing of it stays', async () => {
    const { host } = await open();
    stop();
    stop = () => {};
    await wait();
    expect([host.textContent, voice(), history.scrollRestoration]).toEqual(['', undefined, 'auto']);
  });

  test('routes as components: nested, with a load, a condition and a list', async () => {
    const control = makeControl();
    const host = place();
    const asked: string[] = [];
    stop = framework.tree(host, framework.views(control), async ({ params }) => {
      asked.push(params.id);
      return { name: params.id.toUpperCase() };
    });
    await expect.poll(() => text('main h1')).toBe('MINT');
    // Read once, and one router: also when the framework draws twice to find mistakes.
    expect([text('#tea'), asked]).toEqual(['mint, page 1', ['mint']]);
    const nav = host.querySelector('nav');
    linkIn(host)('Home').click();
    await expect.poll(() => text('main h1')).toBe('Home');
    linkIn(host)('Assam').click();
    await expect.poll(() => text('main h1')).toBe('ASSAM');
    expect(host.querySelector('nav')).toBe(nav);
    linkIn(host)('Form').click();
    await expect.poll(() => text('main h1')).toBe('form');
  });

  test('a page from a server: the browser goes on from there, and loads and draws nothing again', async () => {
    const warned = vi.spyOn(console, 'warn');
    const failed = vi.spyOn(console, 'error');
    const { html, data, code, head } = await commands.shopPage(name, '/teas/mint?page=3');
    expect(code).toBe(200);
    // What the framework wants to run before anything else.
    if (head) new Function(head)();
    history.replaceState(null, '', '/teas/mint?page=3');
    const host = place();
    host.innerHTML = html;
    const heading = host.querySelector('h1')!;
    expect([heading.textContent, text('#tea')]).toEqual(['mint', 'mint, page 3']);
    expect(linkIn(host)('Mint').getAttribute('aria-current')).toBe('page');
    const control = makeControl();
    const router = makeShop(framework.views(control), control, { data });
    const loading: string[] = [];
    router.subscribe(({ status }) => loading.push(status));
    await router.ready();
    const end = framework.hydrate(host, router);
    stop = () => {
      end();
      router.stop();
    };
    await wait();
    expect([host.querySelector('h1') === heading, loading]).toEqual([true, []]);
    expect([document.activeElement, voice(), document.title]).toEqual([document.body, '', 'Tea: mint']);
    host.querySelector('button')!.click();
    await expect.poll(() => host.querySelector('button')!.textContent).toBe('1 cups');
    linkIn(host)('Home').click();
    await expect.poll(focused).toBe('Home');
    expect([warned.mock.calls, failed.mock.calls]).toEqual([[], []]);
  });

  test.skipIf(!framework.wrong)('something else among the routes says what is wrong', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect((async () => framework.wrong?.(place()))()).rejects.toThrow('only <Route> can stand inside');
  });
}
