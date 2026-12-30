import { render } from '@brishstack/web';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  createRouter,
  hash,
  type History,
  Link,
  Outlet,
  RouterView,
  route,
} from '../../src/libraries/brishstack/index.js';

const start = location.href;
let stop = () => {};
beforeEach(() => history.pushState(null, '', '/app'));
afterEach(() => {
  stop();
  document.body.textContent = '';
  history.replaceState(null, '', start);
});
const routes = [route('/'), route('/orders', { children: [route('/'), route('/:id')] })] as const;

/** Ordinary markup, with a router that listens to it. What it does not take is kept from opening for real. */
function listening(markup: string, options: { base?: string; history?: History } = { base: '/app' }) {
  const host = document.body.appendChild(document.createElement('div'));
  host.innerHTML = markup;
  const router = createRouter({ routes, ...options });
  const unlisten = router.listen(host);
  let left = 0;
  const last = (event: Event) => {
    if (!event.defaultPrevented) left++;
    if (!(event.target as Element).closest('[data-real]')) event.preventDefault();
  };
  window.addEventListener('click', last);
  stop = () => {
    window.removeEventListener('click', last);
    unlisten();
    router.stop();
    host.remove();
  };
  return { router, host, unlisten, links: [...host.querySelectorAll('a')], left: () => left };
}

test('listen: ordinary links open their pages without a page load', async () => {
  const { router, links, left, unlisten } = listening(
    '<a href="/app/orders/5?x=1#top"><b>Five</b></a> <a href="orders">Relative</a>',
    { base: '/' },
  );
  // Another router, at the top of the site: `/app/…` is not one of its routes.
  await userEvent.click(links[0]!);
  expect([left(), router.state.location.pathname]).toEqual([1, '/app']);
  await userEvent.click(links[1]!);
  expect([left(), router.state.location.pathname]).toEqual([1, '/orders']);
  unlisten();
  await userEvent.click(links[1]!);
  expect(left()).toBe(2);
});

test('listen: only plain clicks on links inside the app and its base', async () => {
  const { router, links, left } = listening(`
    <a href="/app/orders/5?x=1#top"><b>Five</b></a>
    <a href="/orders">outside the base</a>
    <a href="/application">not the base</a>
    <a href="/app/nope">no route</a>
    <a href="https://other.example/app/orders">another site</a>
    <a href="//other.example/app/orders">another site</a>
    <a href="mailto:a@b.example">mail</a>
    <a href="/app/orders" target="_blank">new tab</a>
    <a href="/app/orders" download>download</a>
    <div contenteditable="true"><a href="/app/orders">being edited</a></div>
    <a>no address</a>
    <button type="button">no link</button>`);
  for (const link of links.slice(1)) await userEvent.click(link);
  await userEvent.click(document.querySelector('button')!);
  expect([left(), router.state.location.href]).toEqual([links.length, '/app']);
  for (const key of ['{Control>}', '{Shift>}', '{Alt>}', '{Meta>}'])
    links[0]!.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        ctrlKey: key === '{Control>}',
        shiftKey: key === '{Shift>}',
        altKey: key === '{Alt>}',
        metaKey: key === '{Meta>}',
      }),
    );
  expect([left(), router.state.location.href]).toEqual([links.length + 4, '/app']);
  await userEvent.click(links[0]!.querySelector('b')!);
  expect([left(), router.state.location.href]).toEqual([links.length + 4, '/app/orders/5?x=1#top']);
  expect(location.pathname).toBe('/app/orders/5');
});

test('listen: a handler that prevented the click wins, and links in an open shadow root work', async () => {
  const { router, host, links } = listening('<a href="/app/orders">Orders</a><p></p>');
  links[0]!.addEventListener('click', (event) => event.preventDefault(), { once: true });
  await userEvent.click(links[0]!);
  expect(router.state.location.pathname).toBe('/');
  const shadow = host.querySelector('p')!.attachShadow({ mode: 'open' });
  shadow.innerHTML = '<a href="/app/orders/7">Seven</a>';
  shadow.querySelector('a')!.click();
  expect(router.state.params).toEqual({ id: '7' });
});

test('listen: a #section of this page is left to the browser, and the router hears of it', async () => {
  const { router, links, left } = listening(
    '<a data-real href="#items">Items</a><div style="height:3000px"></div><button type="button" id="items">x</button>',
  );
  await userEvent.click(links[0]!);
  await expect.poll(() => router.state.location.hash).toBe('#items');
  expect([left(), window.scrollY > 1000]).toEqual([1, true]);
  const { position } = router.state;
  await userEvent.click(links[0]!);
  await expect.poll(left).toBe(2);
  await new Promise((done) => setTimeout(done, 50));
  // The same address again is no new entry.
  expect([router.state.position, router.state.location.hash]).toEqual([position, '#items']);
  router.back();
  await expect.poll(() => router.state.location.hash).toBe('');
  expect(router.state.position).toBe(position - 1);
});

test('listen: addresses after a #', async () => {
  const { router, links, left } = listening(
    '<a href="#/orders/5">Five</a> <a href="/app/orders">another page</a> <a href="#/orders/5#top">Top</a>',
    { history: hash() },
  );
  await userEvent.click(links[1]!);
  expect([left(), router.state.location.pathname]).toEqual([1, '/']);
  await userEvent.click(links[0]!);
  expect([left(), location.pathname, location.hash]).toEqual([1, '/app', '#/orders/5']);
  await userEvent.click(links[2]!);
  expect([left(), router.state.location.hash]).toEqual([1, '#top']);
});

test('listen: around a Link, its handler goes first and its options count', async () => {
  const Shell = () => (
    <>
      <Link to="/orders" onClick={(event: Event) => event.preventDefault()}>
        Stopped
      </Link>
      <Link to="/orders" replace>
        Orders
      </Link>
    </>
  );
  const router = createRouter({
    base: '/app',
    routes: [route('/', { view: Shell, children: [route('/'), route('/orders')] })],
  });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} />, host);
  const unlisten = router.listen(document.body);
  stop = () => {
    unlisten();
    dispose();
    router.stop();
  };
  const { position } = router.state;
  const [stopped, orders] = host.querySelectorAll('a');
  await userEvent.click(stopped!);
  expect(router.state.location.pathname).toBe('/');
  await userEvent.click(orders!);
  expect([router.state.location.pathname, router.state.position]).toEqual(['/orders', position]);
});

test('Link: the keyboard opens it, ctrl and middle clicks are the browser’s', async () => {
  const Shell = () => (
    <>
      <Link to="/orders">Orders</Link>
      <Outlet />
    </>
  );
  const router = createRouter({
    base: '/app',
    routes: [route('/', { view: Shell, children: [route('/'), route('/orders')] })],
  });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} />, host);
  let left = 0;
  const last = (event: Event) => {
    if (!event.defaultPrevented) left++;
    event.preventDefault();
  };
  window.addEventListener('click', last);
  window.addEventListener('auxclick', last);
  stop = () => {
    window.removeEventListener('click', last);
    window.removeEventListener('auxclick', last);
    dispose();
    router.stop();
  };
  const link = host.querySelector('a')!;
  await userEvent.click(link, { modifiers: ['Shift'] });
  await userEvent.click(link, { button: 'middle' });
  expect([left, router.state.location.pathname]).toEqual([2, '/']);
  link.focus();
  await userEvent.keyboard('{Enter}');
  expect(router.state.location.pathname).toBe('/orders');
  expect(link.getAttribute('aria-current')).toBe('page');
});
