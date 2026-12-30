import { render } from '@brishstack/web';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createRouter, Outlet, RouterView, route } from '../../src/libraries/brishstack/index.js';

const start = location.href;
let stop = () => {};
beforeEach(() => history.pushState(null, '', '/app'));
afterEach(() => {
  stop();
  document.body.textContent = '';
  history.replaceState(null, '', start);
});
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A form with something typed in it, whose page a real history cannot always find again. */
function open() {
  let loaded = 0;
  const router = createRouter({
    base: '/app',
    routes: [
      route('/', {
        view: Outlet,
        children: [
          route('/', { view: 'home' }),
          route('/a', { view: 'a' }),
          route('/form', { view: () => <input /> }),
          // At once the first time, and then never.
          route('/slow', { view: 'slow', load: () => (loaded++ ? new Promise(() => {}) : 1) }),
        ],
      }),
    ],
  });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} />, host);
  let dirty = false;
  const ask = vi.fn((_: { href: string }) => false);
  router.block(() => dirty, ask);
  stop = () => {
    dispose();
    router.stop();
  };
  let input: HTMLInputElement;
  return {
    router,
    ask,
    type() {
      input = host.querySelector('input') as HTMLInputElement;
      input.value = 'typed';
      dirty = true;
    },
    clean() {
      dirty = false;
    },
    /** The same field, with its text, at its own address, and nothing goes on moving. */
    async stays(address: string) {
      expect([host.querySelector('input') === input, input.value]).toEqual([true, 'typed']);
      const go = vi.spyOn(history, 'go');
      await wait(1500);
      expect(go).not.toHaveBeenCalled();
      go.mockRestore();
      expect([location.pathname + location.hash, router.state.location.href]).toEqual([address, address]);
      expect(host.querySelector('input')).toBe(input);
    },
  };
}

test('location.replace() to a #section of the form does not ask', async () => {
  const { router, ask, type, stays } = open();
  router.go('/a');
  router.go('/form');
  type();
  location.replace('#x');
  await expect.poll(() => router.state.location.hash).toBe('#x');
  await stays('/app/form#x');
  expect(ask).not.toHaveBeenCalled();
});

test('Back after a location.replace() asks once, and the form stays', async () => {
  const { router, ask, type, stays } = open();
  router.go('/a');
  router.go('/form');
  location.replace('#x');
  await expect.poll(() => router.state.location.hash).toBe('#x');
  type();
  router.back();
  // Not after the 5 seconds for a place that cannot be found again.
  await expect.poll(() => ask.mock.calls.length, { timeout: 1000 }).toBe(1);
  await stays('/app/form#x');
  expect(ask.mock.calls.map(([to]) => to.href)).toEqual(['/app/a']);
});

test('go() with replace on the way back to the form opens the page in its place', async () => {
  const { router, type, clean } = open();
  router.go('/a');
  router.go('/form');
  type();
  const back = () => {
    clean();
    router.go('/', { replace: true });
  };
  // After the router has heard of it and is on its way back.
  window.addEventListener('popstate', back, { once: true });
  history.back();
  await expect.poll(() => router.state.location.href).toBe('/app');
  await wait(1500);
  expect([location.pathname, router.state.location.href]).toEqual(['/app', '/app']);
  router.back();
  await expect.poll(() => router.state.location.href).toBe('/app/a');
});

test('a #section link while a page two steps back loads asks once, and the form stays', async () => {
  const { router, ask, type, stays } = open();
  router.go('/slow');
  await router.ready();
  router.go('/a');
  router.go('/form');
  history.go(-2);
  await expect.poll(() => location.pathname).toBe('/app/slow');
  type();
  const link = document.body.appendChild(document.createElement('a'));
  link.href = '#s';
  link.click();
  await expect.poll(() => ask.mock.calls.length, { timeout: 9000 }).toBe(1);
  await stays('/app/form');
  expect(ask.mock.calls.map(([to]) => to.href)).toEqual(['/app/slow#s']);
}, 20_000);
