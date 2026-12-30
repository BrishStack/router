import { onMount } from '@brishstack/js';
import { render } from '@brishstack/web';
import axe from 'axe-core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  type AfterMoveOptions,
  type AnyRoute,
  afterMove,
  createRouter,
  type ErrorProps,
  hash,
  Link,
  memory,
  notFound,
  Outlet,
  RouterView,
  redirect,
  route,
  type ViewProps,
} from '../../src/libraries/brishstack/index.js';

const start = location.href;
const title = document.title;
let stop = () => {};
beforeEach(() => {
  history.pushState(null, '', '/');
  document.title = 'Shop';
});
afterEach(() => {
  stop();
  document.body.textContent = '';
  document.title = title;
  history.replaceState(null, '', start);
  sessionStorage.clear();
});

const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));
const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
const voice = () => document.querySelector('[role=status]')?.textContent;
const focused = () => document.activeElement?.textContent;
const scrollTo = async (y: number) => {
  window.scrollTo(0, y);
  await frame();
  await frame();
};
const later = () => {
  let done!: () => void;
  const promise = new Promise<void>((a) => (done = a));
  return { promise, done };
};

const Shell = () => (
  <>
    <nav aria-label="Pages">
      <Link to="/">Home</Link> <Link to="/tea">Tea</Link>{' '}
      <Link to="/tea" search={{ page: 2 }}>
        More
      </Link>{' '}
      <Link to="/jam" hash="price">
        Price
      </Link>{' '}
      <Link to="/tea" hash="price">
        Tea price
      </Link>
    </nav>
    <main>
      <Outlet />
    </main>
  </>
);
const tall = (name: string) => () => (
  <>
    <h1>{name}</h1>
    <div style="height:2000px" />
    <h2 id="price">Price of {name}</h2>
    <div style="height:2000px" />
  </>
);
const pages = [
  route('/', { view: tall('Home') }),
  route('/tea', { view: tall('Tea'), title: 'All about tea' }),
  route('/jam', { view: tall('Jam') }),
] as const;

/** Opens the shop, with some of its pages replaced. */
function open(own: readonly AnyRoute[] = [], options?: AfterMoveOptions | false, history = undefined as never) {
  const children = pages.map((page) => own.find(({ path }) => path === page.path) ?? page);
  const router = createRouter({
    routes: [route('/', { view: Shell, children })],
    pendingAfter: 20,
    history,
    notFound: { view: () => <h1>Not found</h1> },
  });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} afterMove={options} />, host);
  stop = () => {
    dispose();
    router.stop();
  };
  return { router, host, link: (name: string) => [...host.querySelectorAll('a')].find((a) => a.textContent === name)! };
}

test('another page: top, title, focus on its h1, and a word to screen readers', async () => {
  const { link } = open();
  await wait();
  // The first page is the browser's work.
  expect([document.title, voice(), document.activeElement]).toEqual(['Shop', '', document.body]);
  await scrollTo(700);
  link('Tea').click();
  await wait();
  expect([focused(), document.title, voice(), window.scrollY]).toEqual(['Tea', 'All about tea', 'All about tea', 0]);
  expect((await axe.run(document.body)).violations.map((v) => v.id)).toEqual([]);
  link('Home').click();
  await wait();
  // No title of its own.
  expect([focused(), document.title, voice()]).toEqual(['Home', 'Shop', 'Home']);
});

test('Back and Forward: to where the page was, also when the focus goes there', async () => {
  const { router, link } = open();
  await wait();
  await scrollTo(700);
  link('Tea').click();
  await wait();
  await scrollTo(1500);
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/');
  await wait();
  expect([window.scrollY, focused()]).toEqual([700, 'Home']);
  history.forward();
  await expect.poll(() => router.state.location.pathname).toBe('/tea');
  await wait();
  expect([window.scrollY, focused()]).toEqual([1500, 'Tea']);
  // A new page in the place of an old one starts at its top.
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/');
  link('Tea').click();
  await wait();
  expect(window.scrollY).toBe(0);
});

test('a change of only query values moves nothing, but the title follows', async () => {
  const { router, link } = open([
    route('/tea', {
      view: tall('Tea'),
      search: (q) => ({ page: q.get('page') ?? '1' }),
      load: ({ search }) => search.page,
      title: (page) => `Tea, page ${page}`,
    }),
  ]);
  link('Tea').click();
  await router.ready();
  await wait();
  await scrollTo(500);
  link('More').focus({ preventScroll: true });
  link('More').click();
  await router.ready();
  await wait();
  expect([window.scrollY, focused(), document.title, voice()]).toEqual([500, 'More', 'Tea, page 2', 'Tea, page 1']);
  router.back();
  await expect.poll(() => document.title).toBe('Tea, page 1');
  await wait();
  expect([window.scrollY, focused()]).toEqual([500, 'More']);
});

test('to a #section: of another page, of this one, again, and Back', async () => {
  const { router, link } = open();
  await wait();
  link('Price').click();
  await wait();
  const top = () => Math.abs(Math.round(document.getElementById('price')!.getBoundingClientRect().top));
  expect([focused(), top()]).toEqual(['Jam', 0]);
  link('Tea').click();
  await wait();
  await scrollTo(300);
  link('Tea price').click();
  await wait();
  // On the same page Tab goes on from the section, as with an ordinary link.
  expect([focused(), top()]).toEqual(['Price of Tea', 0]);
  await scrollTo(100);
  link('Tea price').click();
  await wait();
  expect(top()).toBe(0);
  await scrollTo(150);
  router.reload();
  await wait();
  expect(window.scrollY).toBe(150);
  router.back();
  await expect.poll(() => router.state.location.hash).toBe('');
  await wait();
  expect(window.scrollY).toBe(300);
});

test('an ordinary #section link comes back to where it was used', async () => {
  const { router, host } = open();
  const anchor = host.appendChild(document.createElement('a'));
  anchor.href = '#price';
  await wait();
  await scrollTo(400);
  anchor.click();
  await expect.poll(() => router.state.location.hash).toBe('#price');
  await wait();
  expect(window.scrollY).toBeGreaterThan(1500);
  router.back();
  await expect.poll(() => router.state.location.hash).toBe('');
  await wait();
  expect(window.scrollY).toBe(400);
  // Forward goes to where they had read on to; the link goes to the section again.
  history.forward();
  await expect.poll(() => router.state.location.hash).toBe('#price');
  await wait();
  const section = window.scrollY;
  await scrollTo(section + 300);
  router.back();
  await expect.poll(() => router.state.location.hash).toBe('');
  await wait();
  anchor.click();
  await expect.poll(() => router.state.location.hash).toBe('#price');
  await wait();
  expect(window.scrollY).toBe(section);
});

test('a button that stays on the page does not keep the focus', async () => {
  const { router, host } = open();
  const button = host.appendChild(document.createElement('button'));
  button.onclick = () => router.visit('/tea');
  await wait();
  button.focus();
  button.click();
  await wait();
  expect(focused()).toBe('Tea');
});

test('the first page goes to its #section only, late data or not', async () => {
  history.replaceState(null, '', '/tea#price');
  const data = later();
  const { router } = open([route('/tea', { view: tall('Tea'), load: () => data.promise, title: 'Tea' })]);
  await wait();
  data.done();
  await router.ready();
  await wait();
  expect(Math.abs(Math.round(document.getElementById('price')!.getBoundingClientRect().top))).toBe(0);
  expect([document.title, voice(), document.activeElement]).toEqual(['Tea', '', document.body]);
});

test('a page that is loaded again goes back to where it was, late data or not, and so do those before it', async () => {
  history.replaceState(null, '', '/jam');
  const before = open();
  await wait();
  await scrollTo(900);
  before.router.visit('/#price');
  await wait();
  await scrollTo(1200);
  window.dispatchEvent(new Event('pagehide'));
  stop();
  document.body.textContent = '';
  window.scrollTo(0, 0);
  const visit = vi.spyOn(performance, 'getEntriesByType');
  visit.mockReturnValue([{ type: 'reload' } as never]);
  const data = later();
  const { router } = open([route('/', { view: tall('Home'), load: () => data.promise })]);
  await wait();
  data.done();
  await router.ready();
  await wait();
  expect([window.scrollY, document.activeElement, voice()]).toEqual([1200, document.body, '']);
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/jam');
  await wait();
  expect(window.scrollY).toBe(900);
  stop();
  document.body.textContent = '';
  window.scrollTo(0, 0);
  // Not for a new visit, nor when nothing can be stored.
  visit.mockReturnValue([{ type: 'navigate' } as never]);
  open();
  await wait();
  expect(window.scrollY).toBe(0);
  stop();
  visit.mockImplementation(() => {
    throw new Error('blocked');
  });
  const store = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full');
  });
  open();
  window.dispatchEvent(new Event('pagehide'));
  expect(store).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
});

test('a redirect from the first page is still the first page', async () => {
  const { router } = open(
    [
      route('/', {
        before: () => {
          throw redirect('/tea');
        },
      }),
      route('/tea', { view: tall('Tea'), title: 'Tea' }),
    ],
    undefined,
  );
  await router.ready();
  await wait();
  expect([router.state.location.pathname, document.title, voice()]).toEqual(['/tea', 'Tea', '']);
});

test('a pending view is at the top and says nothing; then the page is announced', async () => {
  const data = later();
  const { router, link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', { view: tall('Tea'), title: () => 'Tea', load: () => data.promise, pending: () => <p>Loading</p> }),
  ]);
  await wait();
  await scrollTo(700);
  link('Tea').click();
  await expect.poll(() => document.querySelector('main')?.textContent).toBe('Loading');
  await wait();
  expect([window.scrollY, voice(), document.title]).toEqual([0, '', 'Shop']);
  data.done();
  await router.ready();
  await wait();
  expect([focused(), voice(), document.title]).toEqual(['Tea', 'Tea', 'Tea']);
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/');
  await wait();
  expect(window.scrollY).toBe(700);
});

test('Back out of a pending view', async () => {
  const { router, link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', { load: () => new Promise(() => {}), pending: () => <p>Loading</p> }),
  ]);
  await wait();
  await scrollTo(700);
  link('Tea').click();
  await expect.poll(() => document.querySelector('main')?.textContent).toBe('Loading');
  await wait();
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/');
  await wait();
  expect([window.scrollY, focused()]).toEqual([700, 'Home']);
});

test('the focus stays where someone, or the page itself, put it', async () => {
  const data = later();
  const Search = () => {
    let input!: HTMLInputElement;
    onMount(() => input.focus());
    return (
      <>
        <h1>Search</h1>
        <input ref={input} aria-label="Words" />
      </>
    );
  };
  const { router, link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', { view: Search }),
    route('/jam', { view: tall('Jam'), load: () => data.promise }),
  ]);
  await wait();
  link('Tea').focus();
  await userEvent.keyboard('{Enter}');
  await wait();
  expect([document.activeElement?.tagName, voice()]).toEqual(['INPUT', 'Search']);
  // A slow page, and meanwhile someone goes on with the keyboard.
  await userEvent.click(link('Price'));
  link('Home').focus();
  data.done();
  await router.ready();
  await wait();
  expect([focused(), voice()]).toEqual(['Home', 'Jam']);
});

test('a second link, used before the first page was there, does not keep the focus', async () => {
  const { link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', { view: tall('Tea') }),
    route('/jam', { load: () => new Promise(() => {}) }),
  ]);
  await wait();
  link('Price').focus();
  link('Price').click();
  link('Tea').focus();
  link('Tea').click();
  await wait();
  expect(focused()).toBe('Tea');
  expect(document.activeElement?.tagName).toBe('H1');
});

test('main when there is no h1, and the same words are said again', async () => {
  const { link } = open([
    route('/', { view: () => <p>One</p>, title: 'Shop' }),
    route('/tea', { view: () => <p>Two</p>, title: 'Shop' }),
  ]);
  await wait();
  link('Tea').click();
  await wait();
  expect(document.activeElement?.tagName).toBe('MAIN');
  const said = voice();
  link('Home').click();
  await wait();
  expect([said, voice()]).toEqual(['Shop', 'Shop\u00a0']);
});

test('Try again that works tells about the page and takes the focus along', async () => {
  let works = false;
  const { router, host, link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', {
      view: tall('Tea'),
      load: () => {
        if (!works) throw new Error('No tea');
      },
      error: (props: ErrorProps) => (
        <>
          <h1>That did not work</h1>
          <button type="button" onClick={props.retry}>
            Try again
          </button>
        </>
      ),
    }),
  ]);
  await wait();
  link('Tea').click();
  await router.ready();
  await wait();
  expect([focused(), voice()]).toEqual(['That did not work', 'That did not work']);
  works = true;
  host.querySelector('button')!.click();
  await router.ready();
  await wait();
  expect([focused(), voice()]).toEqual(['Tea', 'Tea']);
});

test('Try again after an error while drawing, and a reload of what is gone', async () => {
  let bad = true;
  let there = true;
  const { router, host, link } = open([
    route('/', { view: tall('Home') }),
    route('/tea', {
      load: async () => {
        if (!there) throw notFound();
      },
      view: () => {
        if (bad) throw new Error('cannot draw');
        return (
          <>
            <h1>Tea</h1>
            <button type="button">Remove</button>
          </>
        );
      },
      error: (props: ErrorProps) => (
        <>
          <h1>That did not work</h1>
          <button type="button" onClick={props.retry}>
            Try again
          </button>
        </>
      ),
    }),
  ]);
  await wait();
  link('Tea').click();
  await router.ready();
  await wait();
  expect(focused()).toBe('That did not work');
  bad = false;
  host.querySelector('button')!.focus();
  host.querySelector('button')!.click();
  await router.ready();
  await wait();
  expect([focused(), voice()]).toEqual(['Tea', 'Tea']);
  there = false;
  host.querySelector('button')!.focus();
  router.reload();
  await router.ready();
  await wait();
  expect([focused(), voice()]).toEqual(['Not found', 'Not found']);
  // Again, and it is still gone: nothing new to say.
  link('Home').focus();
  router.reload();
  await router.ready();
  await wait();
  expect(focused()).toBe('Home');
  // With the focus on something that stays, it is still said that the page came back.
  there = true;
  router.reload();
  await router.ready();
  await wait();
  expect(voice()).toBe('Tea');
});

test('a slow link, and then a button that opens another page at once', async () => {
  const { router, host, link } = open([
    route('/', { view: tall('Home') }),
    route('/jam', { load: () => new Promise(() => {}) }),
  ]);
  const button = host.appendChild(document.createElement('button'));
  button.onclick = () => router.visit('/tea');
  await wait();
  link('Price').focus();
  link('Price').click();
  button.focus();
  button.click();
  await wait();
  expect([router.state.location.pathname, focused()]).toEqual(['/tea', 'Tea']);
});

test('query values: the focus stays, and goes to the page when what had it is drawn anew', async () => {
  const { router, host } = open([
    route('/', {
      search: (q) => ({ page: q.get('page') ?? '1' }),
      view: (props: ViewProps<'/', unknown, { page: string }>) => (
        <>
          <h1>List</h1>
          {() => {
            const { page } = props.search;
            return <button type="button">Next to {page}</button>;
          }}
          <button type="button">Print</button>
        </>
      ),
    }),
  ]);
  await wait();
  const [next, print] = host.querySelectorAll<HTMLButtonElement>('h1 ~ button');
  print!.focus();
  router.visit('/?page=2');
  await wait();
  expect(focused()).toBe('Print');
  expect(next!.isConnected).toBe(false);
  host.querySelector<HTMLButtonElement>('h1 ~ button')!.focus();
  router.visit('/?page=3');
  await wait();
  expect(focused()).toBe('List');
});

test('each part can be turned off, and the words replaced', async () => {
  const { link } = open(pages, {
    focus: false,
    title: false,
    scroll: false,
    announce: (state) => `Opened ${state.location.pathname}`,
  });
  await wait();
  await scrollTo(700);
  link('Tea').focus({ preventScroll: true });
  link('Tea').click();
  await wait();
  expect([focused(), document.title, window.scrollY, voice()]).toEqual(['Tea', 'Shop', 700, 'Opened /tea']);
  expect(document.activeElement?.tagName).toBe('A');
  expect(history.scrollRestoration).toBe('auto');
  stop();
  // The focus alone does not scroll to its heading.
  const again = open(pages, { scroll: false });
  await wait();
  await scrollTo(700);
  again.link('Home').click();
  await wait();
  expect([document.activeElement?.tagName, window.scrollY]).toEqual(['H1', 700]);
});

test('all of it can be turned off, and it puts back what it changed', async () => {
  const { link } = open(pages, false);
  await scrollTo(700);
  link('Tea').click();
  await wait();
  expect([voice(), document.title, window.scrollY]).toEqual([undefined, 'Shop', 700]);
  stop();
  open(pages, { announce: false });
  await wait();
  expect([voice(), history.scrollRestoration]).toEqual([undefined, 'manual']);
  stop();
  stop = () => {};
  expect(history.scrollRestoration).toBe('auto');
});

test('without a framework, with addresses after a #, and smooth scrolling in the CSS', async () => {
  document.documentElement.style.scrollBehavior = 'smooth';
  const host = document.body.appendChild(document.createElement('div'));
  const router = createRouter({
    history: hash(),
    routes: [route('/', { view: 'Home' }), route('/tea', { view: 'Tea' })],
  });
  const stopMoves = afterMove(router);
  const draw = () => {
    const name = String(router.state.matches[0]?.view);
    host.innerHTML = `<main><h1>${name}</h1><div style="height:3000px"></div><h2 id="${encodeURIComponent('চা')}">x</h2></main>`;
    host.querySelector('h2')!.id = 'চা';
  };
  draw();
  router.subscribe(draw);
  stop = () => {
    document.documentElement.style.scrollBehavior = '';
    stopMoves();
    router.stop();
  };
  await wait();
  window.scrollTo({ top: 900, behavior: 'instant' });
  await wait();
  router.go('/tea', { hash: 'চা' });
  await wait(30);
  expect([focused(), Math.round(host.querySelector('h2')!.getBoundingClientRect().top) < 900]).toEqual(['Tea', true]);
  expect(window.scrollY).toBeGreaterThan(1000);
  router.back();
  await expect.poll(() => router.state.location.pathname).toBe('/');
  await wait(30);
  expect([focused(), window.scrollY]).toEqual(['Home', 900]);
  stopMoves();
  router.go('/tea');
  await wait();
  expect(document.title).toBe('Shop');
  expect(voice()).toBeUndefined();
});

test('with addresses in memory', async () => {
  const { router } = open(pages, undefined, memory() as never);
  await wait();
  await scrollTo(700);
  router.visit('/tea');
  await wait();
  expect(window.scrollY).toBe(0);
  router.back();
  await wait();
  expect(window.scrollY).toBe(700);
});
