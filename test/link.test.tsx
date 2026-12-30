import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { afterEach, expect, test, vi } from 'vitest';
import {
  createRouter,
  hash,
  type History,
  Link,
  memory,
  Outlet,
  RouterView,
  route,
} from '../src/libraries/brishstack/index.js';

let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
});
const open = (links: () => unknown, history: History = memory(), base = '') => {
  const load = vi.fn(() => 1);
  const Shell = () => (
    <>
      {links() as never}
      <Outlet />
    </>
  );
  const router = createRouter({
    base,
    history,
    routes: [
      route('/', {
        view: Shell,
        children: [
          route('/'),
          route('/orders', { children: [route('/'), route('/:id', { load })] }),
          route('/orders-old'),
          route('/f/*path'),
        ],
      }),
    ],
  });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} afterMove={false} />, host);
  stop = () => {
    dispose();
    router.stop();
  };
  return { router, load, links: [...host.querySelectorAll('a')] };
};
/** Whether the router took it. After that the page is kept from opening the link for real. */
const click = (link: Element, init: MouseEventInit = {}) => {
  let taken = false;
  const last = (event: Event) => {
    taken = event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener('click', last, { once: true });
  link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
  return taken;
};

test('is a real link, and a plain click goes through the router', async () => {
  const { router, links } = open(
    () => (
      <Link to="/orders/:id" params={{ id: 'ক/১' }} search={{ page: 2 }} hash="items" class="big" title="Order">
        An <b>order</b>
      </Link>
    ),
    memory('/shop'),
    '/shop',
  );
  const link = links[0]!;
  expect(link.getAttribute('href')).toBe('/shop/orders/%E0%A6%95%2F%E0%A7%A7?page=2#items');
  expect([link.className, link.title, link.innerHTML]).toEqual(['big', 'Order', 'An <b>order</b>']);
  expect(click(link.querySelector('b')!)).toBe(true);
  const { params, location } = await router.ready();
  expect([params, location.search, location.hash]).toEqual([{ id: 'ক/১' }, '?page=2', '#items']);
});

test('leaves everything else to the browser', () => {
  const prevent = (event: Event) => event.preventDefault();
  const { router, links } = open(() => (
    <>
      <Link to="/orders" />
      <Link to="/orders" target="_blank" />
      <Link to="/orders" download />
      <Link to="/orders" onClick={prevent} />
      <Link to="/orders" target="_SELF" />
    </>
  ));
  for (const init of [{ ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }, { button: 1 }])
    expect(click(links[0]!, init), JSON.stringify(init)).toBe(false);
  expect(click(links[1]!)).toBe(false);
  expect(click(links[2]!)).toBe(false);
  click(links[3]!);
  expect(router.state.location.pathname).toBe('/');
  expect(click(links[4]!)).toBe(true);
  expect(router.state.location.pathname).toBe('/orders');
});

test('replace, own handlers and ref; props are live', () => {
  const [id, setId] = signal(1);
  const clicked = vi.fn();
  let element: HTMLAnchorElement | undefined;
  const { router, links } = open(() => (
    <Link
      to="/orders/:id"
      params={{ id: id() }}
      replace
      onClick={clicked}
      ref={(el: HTMLAnchorElement) => (element = el)}
    />
  ));
  expect(element).toBe(links[0]);
  setId(2);
  expect(links[0]?.getAttribute('href')).toBe('/orders/2');
  click(links[0]!);
  expect(clicked).toHaveBeenCalledOnce();
  expect(router.state.position).toBe(0);
});

test('says which page is open', async () => {
  const { router, links } = open(() => (
    <>
      <Link to="/" />
      <Link to="/orders" />
      <Link to="/orders" search={{ page: 2 }} />
      <Link to="/orders/:id" params={{ id: 'a@b' }} />
      <Link to="/orders-old" />
    </>
  ));
  const now = async (address: string) => {
    router.visit(address);
    await router.ready();
    return links
      .map((a) => (a.getAttribute('aria-current') === 'page' ? 'P' : '-') + (a.hasAttribute('data-active') ? 'a' : '-'))
      .join(' ');
  };
  expect(await now('/')).toBe('Pa -- -- -- --');
  expect(await now('/orders')).toBe('-- Pa -a -- --');
  expect(await now('/orders/?page=2&x=1')).toBe('-- Pa Pa -- --');
  // The same page, written differently.
  expect(await now('/orders/a@b')).toBe('-- -a -a Pa --');
  expect(await now('/orders-old')).toBe('-- -- -- -- Pa');
  expect(() => router.visit('/f/%ff')).not.toThrow();
});

test('says so with addresses after a # as well', () => {
  // Where happy-dom went in the tests before.
  window.history.replaceState(null, '', '/');
  const { router, links } = open(() => <Link to="/orders" hash="top" />, hash());
  expect(links[0]?.getAttribute('href')).toBe('#/orders#top');
  click(links[0]!);
  expect(links[0]?.getAttribute('aria-current')).toBe('page');
  router.go('/');
  expect(links[0]?.hasAttribute('data-active')).toBe(false);
});

test('preload, only when asked for', () => {
  const focused = vi.fn();
  const { load, links } = open(() => (
    <>
      <Link to="/orders/:id" params={{ id: 1 }} />
      <Link to="/orders/:id" params={{ id: 2 }} preload onFocus={focused} />
      <Link to="/orders/:id" params={{ id: 3 }} preload />
    </>
  ));
  const [plain, byFocus, byPointer] = links;
  plain?.dispatchEvent(new Event('pointerenter'));
  plain?.dispatchEvent(new Event('focus'));
  byFocus?.dispatchEvent(new Event('focus'));
  byPointer?.dispatchEvent(new Event('pointerenter'));
  return vi.waitFor(() => {
    expect(load).toHaveBeenCalledTimes(2);
    expect(focused).toHaveBeenCalledOnce();
  });
});

test('a link with a hash is the current page only there', () => {
  const { router, links } = open(() => <Link to="/orders" hash="top" />);
  router.go('/orders');
  expect([links[0]?.getAttribute('aria-current'), links[0]?.hasAttribute('data-active')]).toEqual([null, true]);
  router.go('/orders', { hash: 'top' });
  expect(links[0]?.getAttribute('aria-current')).toBe('page');
});

test('onClick takes all that JSX takes: an object, or false', () => {
  const handler = { heard: 0, handleEvent: () => void handler.heard++ };
  const { router, links } = open(() => (
    <>
      <Link to="/orders" onClick={handler} />
      <Link to="/" onClick={false} />
      <Link to="/orders" onClick={{ handleEvent: (event: Event) => event.preventDefault() }} />
    </>
  ));
  expect(click(links[0]!)).toBe(true);
  expect([handler.heard, router.state.location.pathname]).toEqual([1, '/orders']);
  expect(click(links[1]!)).toBe(true);
  expect(router.state.location.pathname).toBe('/');
  click(links[2]!);
  expect(router.state.location.pathname).toBe('/');
});

test('with listen() around them, links keep their handlers and options', () => {
  const prevent = vi.fn((event: Event) => event.preventDefault());
  const { router, links } = open(() => (
    <>
      <Link to="/orders" onClick={prevent} />
      <a href="/orders" onClick={prevent}>
        Orders
      </a>
      <Link to="/orders" replace />
    </>
  ));
  const unlisten = router.listen(document.body);
  click(links[0]!);
  click(links[1]!);
  expect([prevent.mock.calls.length, router.state.location.pathname]).toEqual([2, '/']);
  click(links[2]!);
  expect([router.state.location.pathname, router.state.position]).toEqual(['/orders', 0]);
  unlisten();
});
