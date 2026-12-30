import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AnyRoute,
  browser,
  createRouter,
  type History,
  hash,
  memory,
  notFound,
  type RouterOptions,
  type RouterState,
  redirect,
  route,
} from '../src/core/index.js';

/** A promise that the test settles itself. */
function later<T = unknown>() {
  let done!: (value: T) => void;
  let fail!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => ([done, fail] = [a, b]));
  return { promise, done, fail };
}
const open = <const R extends readonly AnyRoute[]>(
  routes: R,
  address = '/',
  more: Partial<Omit<RouterOptions<readonly AnyRoute[]>, 'routes'>> = {},
) => createRouter({ routes, history: memory(address), ...more });
const views = (state: RouterState) => state.matches.map((m) => m.view).join('>');
const settle = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('load', () => {
  it('shows the old page until the data is there, and changes the address with it', async () => {
    const data = later();
    const router = open([route('/', { view: 'home' }), route('/a/:id', { view: 'a', load: () => data.promise })]);
    router.go('/a/:id', { params: { id: 1 } });
    expect([router.state.status, views(router.state), router.state.location.pathname]).toEqual([
      'loading',
      'home',
      '/',
    ]);
    data.done('tea');
    const state = await router.ready();
    expect([state.status, views(state), state.location.pathname]).toEqual(['idle', 'a', '/a/1']);
    expect(state.matches[0]?.data).toBe('tea');
  });
  it('says where it is going until it is there, also when another move takes over', async () => {
    const slow = later();
    const routes = [
      route('/', { view: 'home' }),
      route('/list', { search: (q) => ({ word: q.get('word') }), pending: 'wait', load: () => slow.promise }),
    ];
    const router = open(routes);
    const next = () => router.state.next?.href;
    expect(next()).toBeUndefined();
    router.go('/list', { search: { word: 'as' } });
    expect([router.state.location.href, next()]).toEqual(['/', '/list?word=as']);
    router.go('/list', { search: { word: 'assam' } });
    expect([router.state.location.href, next()]).toEqual(['/', '/list?word=assam']);
    // The address has come along with the `pending` view, so it is not on its way any more.
    await vi.advanceTimersByTimeAsync(500);
    expect([router.state.location.href, next()]).toEqual(['/list?word=assam', undefined]);
    slow.done(1);
    expect((await router.ready()).next).toBeUndefined();
    router.go('/list', { search: { word: 'x' } });
    router.go('/');
    expect([router.state.status, next()]).toEqual(['idle', undefined]);
  });
  it('says the last place to every listener, when one of them moves on', () => {
    const wait = () => new Promise(() => {});
    const router = open([route('/', {}), route('/a', { load: wait }), route('/b', { load: wait })]);
    const seen: unknown[] = [];
    router.subscribe(({ next }) => next?.pathname === '/a' && router.go('/b'));
    router.subscribe(({ next }) => seen.push(next?.pathname));
    router.go('/a');
    expect([seen, router.state.next?.pathname]).toEqual([['/b'], '/b']);
  });
  it('gives load its params, checked query values and place', async () => {
    const load = vi.fn();
    const router = open(
      [
        route('/s/:shop', {
          search: (q) => ({ lang: q.get('lang') }),
          load,
          children: [route('/o/:id', { search: (q) => ({ page: Number(q.get('page')) }), load })],
        }),
      ],
      '/s/tea/o/5?page=2&lang=bn&other=1',
    );
    await router.ready();
    const [outer, inner] = load.mock.calls.map(([context]) => context);
    expect([outer.params, outer.search]).toEqual([{ shop: 'tea' }, { lang: 'bn' }]);
    expect([inner.params, inner.search]).toEqual([
      { shop: 'tea', id: '5' },
      { lang: 'bn', page: 2 },
    ]);
    expect(inner.location.pathname).toBe('/s/tea/o/5');
  });
  it('loads parents and children side by side; a child can wait for its parent', async () => {
    const parent = later<number>();
    const child = vi.fn(async ({ parent }) => (await parent) + 1);
    const router = open(
      [route('/a', { load: () => parent.promise, children: [route('/b', { load: child })] })],
      '/a/b',
    );
    await settle();
    expect(child).toHaveBeenCalledOnce();
    parent.done(1);
    expect((await router.ready()).matches.map((m) => m.data)).toEqual([1, 2]);
  });
  it('loads again only what changed', async () => {
    const [shop, order] = [vi.fn(() => 'shop'), vi.fn(() => 'order')];
    const routes = [
      route('/:shop', {
        load: shop,
        children: [route('/o/:id', { search: (q) => ({ page: q.get('page') ?? '1' }), load: order })],
      }),
    ] as const;
    const router = open(routes, '/tea/o/1');
    const times = async (address: string) => {
      router.visit(address);
      await router.ready();
      return [shop.mock.calls.length, order.mock.calls.length];
    };
    expect(await times('/tea/o/1#top')).toEqual([1, 1]);
    expect(await times('/tea/o/1?unknown=1')).toEqual([1, 1]);
    expect(await times('/tea/o/2')).toEqual([1, 2]);
    expect(await times('/tea/o/2?page=2')).toEqual([1, 3]);
    expect(await times('/jam/o/2?page=2')).toEqual([2, 4]);
    expect(router.state.matches.map((m) => m.data)).toEqual(['shop', 'order']);
    router.reload();
    await router.ready();
    expect([shop.mock.calls.length, order.mock.calls.length]).toEqual([3, 5]);
  });
  it('text in the path of a parent is not one of its params, also with the same name', async () => {
    const load = vi.fn(({ params }) => params);
    const router = open([route('/id', { load, children: [route('/:id', {})] })], '/id/1');
    await router.ready();
    router.visit('/id/2');
    await router.ready();
    expect([load.mock.calls.length, router.state.matches[0]?.data]).toEqual([1, {}]);
  });
  it('a newer move cancels the older one, and its late answer is never shown', async () => {
    const [a, b] = [later(), later()];
    let signal: AbortSignal | undefined;
    const router = open([
      route('/', { view: 'home' }),
      route('/a', {
        view: 'a',
        load: (c) => {
          signal = c.signal;
          return a.promise;
        },
      }),
      route('/b', { view: 'b', load: () => b.promise }),
    ]);
    const seen: string[] = [];
    router.subscribe((state) => seen.push(`${state.status} ${views(state)}`));
    router.go('/a');
    await settle();
    expect(signal?.aborted).toBe(false);
    router.go('/b');
    expect(signal?.aborted).toBe(true);
    b.done(1);
    await router.ready();
    a.done(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen).toEqual(['loading home', 'loading home', 'idle b']);
    router.back();
    expect(views(router.state)).toBe('home');
  });
  it('a load that uses signal.onabort for itself changes nothing about that', async () => {
    const cancel = vi.fn();
    const load = ({ signal }: { signal: AbortSignal }) => {
      signal.onabort = cancel;
      return new Promise(() => {});
    };
    const router = open([
      route('/', { view: 'home' }),
      route('/a', { load, pending: 'wait' }),
      route('/b', { view: 'b' }),
    ]);
    router.go('/a');
    await settle();
    router.go('/b');
    await vi.advanceTimersByTimeAsync(5000);
    expect([cancel.mock.calls.length, views(router.state), router.state.location.pathname]).toEqual([1, 'b', '/b']);
  });
  it('a move to a page with nothing to load also cancels', async () => {
    const a = later();
    const router = open([
      route('/', { view: 'home' }),
      route('/a', { load: () => a.promise }),
      route('/c', { view: 'c' }),
    ]);
    router.go('/a');
    await settle();
    router.go('/c');
    expect([views(router.state), router.state.status]).toEqual(['c', 'idle']);
    a.fail(new Error('late'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(views(router.state)).toBe('c');
  });
  it('Back while a page loads', async () => {
    const slow = later();
    const router = open([
      route('/', { view: 'home' }),
      route('/a', { view: 'a' }),
      route('/b', { view: 'b', load: () => slow.promise }),
    ]);
    router.go('/a');
    router.go('/b');
    await settle();
    router.back();
    expect(views(router.state)).toBe('home');
    slow.done(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('pending', () => {
  const page = () => {
    const slow = later();
    const router = open([
      route('/', { view: 'home' }),
      route('/s', {
        view: 'shell',
        load: () => 'fast',
        pending: 'wait',
        children: [route('/a', { view: 'a', load: () => slow.promise })],
      }),
    ]);
    return { slow, router };
  };
  it('shows after half a second, in its own place, with the new address', async () => {
    const { slow, router } = page();
    router.go('/s/a');
    await vi.advanceTimersByTimeAsync(499);
    expect(views(router.state)).toBe('home');
    await vi.advanceTimersByTimeAsync(1);
    expect(views(router.state)).toBe('shell>wait');
    expect(router.state.matches.map((m) => m.status)).toEqual(['ready', 'pending']);
    expect([router.state.location.pathname, router.state.status]).toEqual(['/s/a', 'loading']);
    slow.done(1);
    expect(views(await router.ready())).toBe('shell>a');
    router.back();
    expect(views(router.state)).toBe('home');
  });
  it('does not show for something quick', async () => {
    const { slow, router } = page();
    const seen: string[] = [];
    router.subscribe((state) => seen.push(views(state)));
    router.go('/s/a');
    await vi.advanceTimersByTimeAsync(300);
    slow.done(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(seen).toEqual(['home', 'shell>a']);
  });
  it('shows at once when there is no old page', async () => {
    const slow = later();
    const router = open([route('/', { view: 'home', load: () => slow.promise })], '/', { pending: 'wait' });
    expect([views(router.state), router.state.status]).toEqual(['wait', 'loading']);
    slow.done(1);
    expect(views(await router.ready())).toBe('home');
  });
  it('on the first page shows inside the parents that have nothing to load', async () => {
    const data = later();
    const router = open([
      route('/', { view: 'shell', children: [route('/', { view: 'a', pending: 'wait', load: () => data.promise })] }),
    ]);
    await settle();
    expect([router.state.status, views(router.state)]).toEqual(['loading', 'shell>wait']);
    data.done(1);
    expect(views(await router.ready())).toBe('shell>a');
  });
  it('does not take the page away while it reloads', async () => {
    let slow = later();
    const router = open([route('/', { view: 'home', pending: 'wait', load: () => slow.promise })]);
    slow.done(1);
    await router.ready();
    slow = later();
    router.reload();
    await vi.advanceTimersByTimeAsync(2000);
    expect([views(router.state), router.state.status]).toEqual(['home', 'loading']);
    slow.done(2);
    expect((await router.ready()).matches[0]?.data).toBe(2);
  });
});

describe('before, redirect and notFound', () => {
  it('runs parents first, each time, and before any load', async () => {
    const log: string[] = [];
    const say = (text: string) => async () => void log.push(text);
    const router = open(
      [
        route('/a', {
          before: say('before a'),
          load: say('load a'),
          children: [route('/:id', { before: say('before id'), load: say('load id') })],
        }),
      ],
      '/a/1',
    );
    await router.ready();
    expect(log).toEqual(['before a', 'before id', 'load a', 'load id']);
    log.length = 0;
    router.go('/a/:id' as never, { params: { id: 1 } } as never);
    await router.ready();
    expect(log).toEqual(['before a', 'before id']);
  });
  it('a redirect fetches nothing, and Back skips the page that sent on', async () => {
    const load = vi.fn();
    const router = open([
      route('/', { view: 'home' }),
      route('/account', {
        before: ({ location }) => {
          throw redirect('/in/:how', { params: { how: 'mail' }, search: { next: location.href } });
        },
        load,
      }),
      route('/in/:how', { view: 'sign in' }),
    ]);
    router.go('/account');
    const state = await router.ready();
    expect([views(state), state.location.href]).toEqual(['sign in', '/in/mail?next=%2Faccount']);
    expect(load).not.toHaveBeenCalled();
    router.back();
    expect(views(router.state)).toBe('home');
  });
  it('at the start, and from load too', async () => {
    const history = memory('/old');
    const router = open(
      [
        route('/new', { view: 'new' }),
        route('/old', {
          load: () => {
            throw redirect('/new');
          },
        }),
      ],
      '/',
      { history },
    );
    expect(views(await router.ready())).toBe('new');
    expect(history.get()).toBe('/new');
  });
  it('going round in circles ends in an error', async () => {
    const to = (path: string) => () => {
      throw redirect(path as '/');
    };
    const router = open([route('/a', { before: to('/b') }), route('/b', { before: to('/a') })], '/a', {
      error: 'oops',
    });
    const state = await router.ready();
    expect(views(state)).toBe('oops');
    expect(String(state.matches[0]?.error)).toContain('redirects');
  });
  it('a redirect to a path that is not there is an error too, not a hang', async () => {
    const router = open(
      [
        route('/', {
          before: () => {
            throw redirect('/nope');
          },
        }),
      ],
      '/',
      { error: 'oops' },
    );
    expect(String((await router.ready()).matches[0]?.error)).toContain('/nope');
  });
  it('notFound() keeps the parents', async () => {
    const router = open(
      [
        route('/o', {
          view: 'orders',
          children: [
            route('/:id', {
              view: 'order',
              load: () => {
                throw notFound();
              },
            }),
          ],
        }),
      ],
      '/o/5',
      { notFound: { view: 'missing' } },
    );
    const state = await router.ready();
    expect([views(state), state.code, state.status]).toEqual(['orders>missing', 404, 'idle']);
  });
});

it('gives every title anew on reload, such as in another language, also that of a missing page', async () => {
  let words = { home: 'Home', none: 'Not here' };
  const router = open([route('/', { view: 'home', title: () => words.home })], '/', {
    notFound: { view: 'none', title: () => words.none },
  });
  expect((await router.ready()).title).toBe('Home');
  words = { home: 'الرئيسية', none: 'لا يوجد' };
  router.reload();
  expect((await router.ready()).title).toBe('الرئيسية');
  router.visit('/nowhere');
  expect((await router.ready()).title).toBe('لا يوجد');
  words = { home: 'Home', none: 'Not here' };
  router.reload();
  expect((await router.ready()).title).toBe('Not here');
});

describe('errors', () => {
  const boom = new Error('boom');
  it('show in the place of the view that failed; reload tries again', async () => {
    const load = vi.fn().mockRejectedValueOnce(boom).mockResolvedValue('fine');
    const router = open(
      [route('/a', { view: 'a', error: 'oops', children: [route('/b', { view: 'b', load })] })],
      '/a/b',
    );
    const state = await router.ready();
    expect(views(state)).toBe('a>oops');
    expect(state.matches[1]).toMatchObject({ status: 'error', error: boom });
    router.reload();
    expect(views(await router.ready())).toBe('a>b');
  });
  it('also those of a search function, without loading', async () => {
    const load = vi.fn();
    const search = () => {
      throw boom;
    };
    expect(views(open([route('/', { view: 'home', search })], '/', { error: 'oops' }).state)).toBe('oops');
    const router = open([route('/', { search, load })], '/', { error: 'oops' });
    expect((await router.ready()).matches[0]?.error).toBe(boom);
    expect(load).not.toHaveBeenCalled();
  });
  it('are not swallowed when there is no view for them', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    vi.stubGlobal('document', {});
    const load = () => Promise.reject(boom);
    await open([route('/', { load })]).ready();
    expect(report).toHaveBeenCalledExactlyOnceWith(boom);
    await open([route('/', { load, error: 'oops' })]).ready();
    expect(report).toHaveBeenCalledOnce();
  });
  it('a parent that fails does not wait for its children', async () => {
    const child = later();
    const routes = [
      route('/a', { load: () => Promise.reject(boom), children: [route('/b', { load: () => child.promise })] }),
    ];
    const state = await open(routes, '/a/b', { error: 'oops' }).ready();
    expect(views(state)).toBe('oops');
    child.fail(new Error('nobody waits for this'));
  });
});

describe('lazy', () => {
  it('brings the rest of a route once', async () => {
    const lazy = vi.fn(async () => ({
      view: 'a',
      load: ({ params }: { params: { id?: string } }) => params.id,
      title: 'A',
    }));
    const router = open([route('/', { view: 'home' }), route('/a/:id', { lazy })]);
    expect(lazy).not.toHaveBeenCalled();
    for (const id of [1, 2]) {
      router.go('/a/:id', { params: { id } });
      const state = await router.ready();
      expect([views(state), state.matches[0]?.data, state.title]).toEqual(['a', String(id), 'A']);
    }
    expect(lazy).toHaveBeenCalledOnce();
  });
  it('tries again after it failed', async () => {
    const lazy = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ view: 'a' });
    const router = open([route('/a', { lazy })], '/a', { error: 'oops' });
    expect(views(await router.ready())).toBe('oops');
    router.reload();
    expect(views(await router.ready())).toBe('a');
  });
});

it('the title is that of the innermost route that has one', async () => {
  const router = open(
    [
      route('/', {
        title: 'Shop',
        children: [route('/a', { title: (tea) => `Tea: ${tea}`, load: () => 'Assam' }), route('/b')],
      }),
    ],
    '/a',
  );
  expect((await router.ready()).title).toBe('Tea: Assam');
  router.go('/b');
  expect(router.state.title).toBe('Shop');
});

describe('preload', () => {
  const page = () => {
    const load = vi.fn(async () => 'data');
    const router = open([route('/', { view: 'home' }), route('/a/:id', { view: 'a', load })]);
    const prepare = () => router.preload('/a/:id', { params: { id: 1 } });
    const go = async () => {
      router.go('/a/:id', { params: { id: 1 } });
      await router.ready();
    };
    return { load, router, prepare, go };
  };
  it('is used once', async () => {
    const { load, router, prepare, go } = page();
    await prepare();
    await prepare();
    expect([load.mock.calls.length, views(router.state), router.state.status]).toEqual([1, 'home', 'idle']);
    await go();
    expect([load.mock.calls.length, router.state.matches[0]?.data]).toEqual([1, 'data']);
    router.back();
    await go();
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('is thrown away after 30 seconds', async () => {
    const { load, prepare, go } = page();
    await prepare();
    vi.setSystemTime(Date.now() + 30_001);
    await go();
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('a failed one is tried again, and nobody hears of it', async () => {
    const { load, router, prepare, go } = page();
    load.mockRejectedValueOnce(new Error('offline'));
    await prepare();
    await go();
    expect(router.state.matches[0]?.data).toBe('data');
  });
  it('fetches nothing where before says no', async () => {
    const load = vi.fn();
    const router = open([
      route('/', {}),
      route('/a', {
        before: () => {
          throw redirect('/');
        },
        load,
      }),
    ]);
    await router.preload('/a');
    expect(load).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('block', () => {
  const page = () => {
    const router = open([route('/', { view: 'home' }), route('/form', { view: 'form' }), route('/c', { view: 'c' })]);
    router.go('/form');
    return router;
  };
  it('asks only when there is something to lose, and stays when told to', async () => {
    const router = page();
    let dirty = false;
    const ask = vi.fn(async () => false);
    const stop = router.block(() => dirty, ask);
    router.go('/c');
    await settle();
    expect(views(router.state)).toBe('c');
    router.go('/form');
    dirty = true;
    router.go('/c');
    await settle();
    expect(views(router.state)).toBe('form');
    expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ pathname: '/c' }));
    ask.mockResolvedValue(true);
    router.go('/c');
    await settle();
    expect(views(router.state)).toBe('c');
    router.go('/form');
    await settle();
    stop();
    router.go('/c');
    expect(views(router.state)).toBe('c');
  });
  it('also for Back, and the address stays right', async () => {
    const history = memory('/');
    const router = open([route('/', { view: 'home' }), route('/form', { view: 'form' })], '/', { history });
    router.go('/form');
    const answer = later<boolean>();
    const ask = vi.fn(() => answer.promise);
    router.block(() => true, ask);
    router.back();
    await settle();
    expect([history.get(), views(router.state)]).toEqual(['/form', 'form']);
    answer.done(true);
    await settle();
    expect([history.get(), views(router.state)]).toEqual(['/', 'home']);
  });
  it('without a question it always stays; a change on the same page is not leaving', async () => {
    const router = page();
    router.block(() => true);
    router.go('/form', { search: { tab: 2 }, hash: 'x' });
    expect(router.state.location.href).toBe('/form?tab=2#x');
    router.go('/c');
    await settle();
    expect(views(router.state)).toBe('form');
  });
  it('only the last of two questions counts', async () => {
    const router = page();
    const answers = [later<boolean>(), later<boolean>()];
    let n = 0;
    router.block(
      () => true,
      () => (answers[n++] as (typeof answers)[0]).promise,
    );
    router.go('/c');
    router.go('/');
    answers[1]?.done(true);
    await settle();
    answers[0]?.done(true);
    await settle();
    expect(views(router.state)).toBe('home');
  });
});

it('stop() cancels what is loading', async () => {
  let signal: AbortSignal | undefined;
  const router = open([
    route('/', { view: 'home' }),
    route('/a', {
      load: (c) => {
        signal = c.signal;
        return new Promise(() => {});
      },
    }),
  ]);
  router.go('/a');
  await settle();
  router.stop();
  expect(signal?.aborted).toBe(true);
});

it('a page whose parent failed is still a page that exists', async () => {
  const router = open([
    route('/', { view: 'home' }),
    route('/a', {
      load: () => Promise.reject(new Error('down')),
      error: 'failed',
      children: [route('/b', { view: 'b' })],
    }),
  ]);
  router.go('/a/b');
  const state = await router.ready();
  expect(state.matches.map((m) => m.view)).toEqual(['failed']);
  expect(state.code).toBe(500);
});

it('reload never uses what was preloaded', async () => {
  let count = 0;
  const router = open([route('/', { view: 'home' }), route('/a', { load: async () => ++count })]);
  router.go('/a');
  await router.preload('/a');
  await router.ready();
  router.reload();
  const { matches } = await router.ready();
  expect(matches[0]?.data).toBe(count);
  expect(count).toBe(3);
});

it('preload takes the data of a parent that shows already', async () => {
  const shop = vi.fn(async () => 'tea shop');
  const order = vi.fn(async ({ parent }: { parent: Promise<unknown> }) => `order of ${await parent}`);
  const router = open([route('/', { load: shop, children: [route('/o', { load: order })] }), route('/x')], '/x');
  router.go('/o');
  await router.ready();
  router.reload();
  await router.ready();
  expect([shop.mock.calls.length, order.mock.calls.length]).toEqual([2, 2]);
  await router.preload('/o');
  expect([shop.mock.calls.length, order.mock.calls.length]).toEqual([2, 2]);
  expect(router.state.matches.map((m) => m.data)).toEqual(['tea shop', 'order of tea shop']);
});

/**
 * A history whose moves arrive late, one by one, as in a browser. A `lossy` one forgets a move that a
 * listener asks for while another is on its way, as Chromium does.
 */
function late(start: string, lossy = false): History {
  const inner = memory(start);
  let waiting = 0;
  let telling = false;
  return {
    ...inner,
    move(steps) {
      if (lossy && waiting && telling) return;
      waiting++;
      setTimeout(() => {
        waiting--;
        telling = true;
        inner.move(steps);
        telling = false;
      }, 4 * waiting);
    },
  };
}

/**
 * The history of a browser: `go()` arrives later, and `lost()` ones never do. `replace` and `add` are what
 * `location.replace()` and a link do, which leave an entry without our state.
 */
function tab({ takes = 5, lost = () => false }: { takes?: number; lost?: () => boolean } = {}) {
  type Entry = { url: string; state: unknown };
  const entries: Entry[] = [{ url: 'http://x/', state: null }];
  let at = 0;
  let frames = 0;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };
  const full = (url = '') => new URL(url, entries[at]?.url).href;
  const push = (state: unknown, url?: string) => {
    const entry = { url: full(url), state };
    entries.splice(++at, entries.length, entry);
  };
  const put = (state: unknown, url?: string) => {
    entries[at] = { url: full(url), state };
  };
  const go = vi.fn((steps: number) => {
    if (lost()) return;
    setTimeout(() => {
      if (!entries[at + steps]) return;
      at += steps;
      tell();
    }, takes);
  });
  vi.stubGlobal('window', {
    history: {
      get state() {
        return entries[at]?.state;
      },
      get length() {
        return entries.length + frames;
      },
      pushState: (state: unknown, _: string, url?: string) => push(state, url),
      replaceState: (state: unknown, _: string, url?: string) => put(state, url ?? entries[at]?.url),
      go,
    },
    addEventListener: (name: string, listener: () => void) => name === 'popstate' && listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  });
  const part = (name: 'pathname' | 'search' | 'hash') => new URL(entries[at]?.url ?? '')[name];
  vi.stubGlobal('location', {
    get pathname() {
      return part('pathname');
    },
    get search() {
      return part('search');
    },
    get hash() {
      return part('hash');
    },
  });
  return {
    go,
    replace(url: string) {
      put(null, url);
      tell();
    },
    add(url: string) {
      push(null, url);
      tell();
    },
    /** A frame in the page opens another page, which counts for the length too. */
    frame() {
      frames++;
    },
    addresses: () => entries.map(({ url }) => url.slice('http://x'.length)),
  };
}

it('a change of only query values does not ask, also on a page that failed or is not there', async () => {
  const frame = (children: readonly AnyRoute[]) => route('/', { view: 'frame', error: 'failed', children });
  const load = () => Promise.reject(new Error('no'));
  const gone = () => Promise.reject(notFound());
  const router = open(
    [frame([route('/', { view: 'home' }), route('/bad/:id', { load }), route('/gone', { load: gone })])],
    '/',
    { notFound: { view: 'missing' } },
  );
  const ask = vi.fn(() => false);
  for (const [address, view] of [
    ['/bad/1', 'frame>failed'],
    ['/gone', 'frame>missing'],
    ['/no/such', 'missing'],
  ] as const) {
    router.visit(address);
    await router.ready();
    expect(views(router.state)).toBe(view);
    const unblock = router.block(() => true, ask);
    router.visit(`${address}?page=2`);
    await router.ready();
    expect([ask.mock.calls.length, router.state.location.search]).toEqual([0, '?page=2']);
    router.visit(address === '/bad/1' ? '/bad/2' : '/');
    await settle();
    expect([ask.mock.calls.length, router.state.location.search]).toEqual([1, '?page=2']);
    ask.mockClear();
    unblock();
  }
});

describe('what is typed while the next page loads', () => {
  const page = (options: Partial<Parameters<typeof createRouter>[0]> = {}) => {
    const history = memory('/form');
    const slow = later<string>();
    const load = vi.fn(() => slow.promise);
    const router = open(
      [
        route('/', { view: 'home', load, pending: 'wait' }),
        route('/form', { view: 'form' }),
        route('/slow', { view: 'slow', load, pending: 'wait' }),
        route('/old', {
          before: async () => {
            throw redirect('/slow');
          },
        }),
      ],
      '/form',
      { history, pendingAfter: 100_000, ...options },
    );
    const form = { dirty: false };
    const answer = later<boolean>();
    const ask = vi.fn((_to: { pathname: string }) => answer.promise);
    router.block(() => form.dirty, ask);
    const now = () => [views(router.state), history.get(), router.state.status];
    return { router, slow, load, form, ask, answer, now };
  };

  it.each(['/slow', '/old'])('asks before the page shows, and loads once (%s)', async (address) => {
    const { router, slow, load, form, ask, answer, now } = page();
    router.visit(address);
    form.dirty = true;
    slow.done('data');
    await settle();
    expect(now()).toEqual(['form', '/form', 'idle']);
    expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ pathname: '/slow' }));
    answer.done(true);
    await settle();
    expect(now()).toEqual(['slow', '/slow', 'idle']);
    expect(router.state.matches[0]?.data).toBe('data');
    expect(load).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledOnce();
  });
  it('stays when told to, and a later move asks again', async () => {
    const { router, slow, form, ask, answer, now } = page();
    router.go('/slow');
    form.dirty = true;
    slow.done('data');
    answer.done(false);
    await settle();
    expect(now()).toEqual(['form', '/form', 'idle']);
    router.go('/slow');
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('asks before a `pending` view takes the place of the form', async () => {
    const { router, slow, form, ask, answer, now } = page({ pendingAfter: 1 });
    router.go('/slow');
    form.dirty = true;
    await settle();
    await vi.advanceTimersByTimeAsync(5);
    expect(ask).toHaveBeenCalledOnce();
    expect(now()).toEqual(['form', '/form', 'idle']);
    answer.done(true);
    await vi.advanceTimersByTimeAsync(5);
    expect(views(router.state)).toBe('wait');
    slow.done('data');
    await settle();
    expect(now()).toEqual(['slow', '/slow', 'idle']);
    expect(ask).toHaveBeenCalledOnce();
  });
  it('someone who agreed to leave is not asked twice', async () => {
    const { router, slow, form, ask, answer, now } = page();
    form.dirty = true;
    router.go('/slow');
    answer.done(true);
    await settle();
    expect(now()).toEqual(['form', '/form', 'loading']);
    slow.done('data');
    await settle();
    expect(now()).toEqual(['slow', '/slow', 'idle']);
    expect(ask).toHaveBeenCalledOnce();
  });
  it('a yes counts for one move only', async () => {
    const { router, slow, form, ask, answer, now } = page();
    form.dirty = true;
    router.go('/slow');
    answer.done(true);
    slow.done('data');
    await settle();
    form.dirty = false;
    router.go('/form');
    router.visit('/old');
    form.dirty = true;
    ask.mockResolvedValue(false);
    await settle();
    expect(now()).toEqual(['form', '/form', 'idle']);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('a reload that is sent to another page asks too', async () => {
    let signedIn = true;
    const router = open(
      [
        route('/', { view: 'sign in' }),
        route('/form', {
          view: 'form',
          before: async () => {
            if (!signedIn) throw redirect('/');
          },
        }),
      ],
      '/form',
    );
    await router.ready();
    const ask = vi.fn(async () => false);
    router.block(() => true, ask);
    signedIn = false;
    router.reload();
    await settle();
    expect(ask).toHaveBeenCalledOnce();
    expect(views(router.state)).toBe('form');
  });
  it('Back: returns to the form, asks there, and goes on after a yes', async () => {
    const { router, slow, form, load, ask, answer } = page();
    router.go('/slow');
    slow.done('data');
    await settle();
    router.go('/form');
    const second = later<string>();
    load.mockReturnValue(second.promise);
    router.back();
    await settle();
    expect(router.state.status).toBe('loading');
    form.dirty = true;
    second.done('again');
    await settle();
    expect(ask).toHaveBeenCalledOnce();
    expect([views(router.state), router.state.position, router.state.status]).toEqual(['form', 2, 'idle']);
    answer.done(true);
    await vi.advanceTimersByTimeAsync(5);
    expect(views(router.state)).toBe('slow');
    expect([router.state.position, router.state.fresh, router.state.matches[0]?.data]).toEqual([1, false, 'again']);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('Back while a page is blocked, in a browser', () => {
  const start = (options?: Parameters<typeof tab>[0], use = browser) => {
    const place = tab(options);
    const history = use();
    const router = createRouter({
      history,
      routes: [
        route('/', { view: 'home' }),
        route('/a', { view: 'a' }),
        route('/form', { view: 'form' }),
        route('/c', { view: 'c' }),
        route('/slow', { view: 'slow', load: () => new Promise((done) => setTimeout(done, 3000)) }),
      ],
    });
    const form = { dirty: false, leave: false };
    const ask = vi.fn(async (_: { href: string }) => form.leave);
    router.block(() => form.dirty, ask);
    const seen: string[] = [];
    router.subscribe((state) => seen.push(views(state)));
    const now = () => [history.get(), router.state.location.href, views(router.state), router.state.status];
    const page = (address: string, view: string) => [address, address, view, 'idle'];
    const asked = () => ask.mock.calls.map(([to]) => to.href);
    return { place, router, form, seen, now, page, asked };
  };
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('location.replace() to a #section of the page is no reason to ask', async () => {
    const { place, router, form, now, page, asked } = start();
    router.go('/a');
    router.go('/form');
    form.dirty = true;
    place.replace('/form#x');
    await wait(10_000);
    expect(now()).toEqual(page('/form#x', 'form'));
    expect([asked(), place.go.mock.calls.length, vi.getTimerCount()]).toEqual([[], 0, 0]);
  });
  for (const leave of [false, true]) {
    const name = leave ? 'leave' : 'stay';
    it(`Back after a location.replace(), to a page that cannot be found again (${name})`, async () => {
      const { place, router, form, seen, now, page, asked } = start();
      router.go('/a');
      router.go('/form');
      // Now the length of the history does not tell that the next one takes a place.
      place.frame();
      place.replace('/form#x');
      Object.assign(form, { dirty: true, leave });
      seen.length = 0;
      router.back();
      await wait(4900);
      expect([asked(), new Set(seen)]).toEqual([[], new Set()]);
      await wait(5000);
      expect(asked()).toEqual(['/a']);
      expect(now()).toEqual(leave ? page('/a', 'a') : page('/form#x', 'form'));
      expect(place.addresses()).toEqual(['/', '/a', '/form#x', ...(leave ? ['/a'] : [])]);
      expect(router.state.position).toBe(leave ? 4 : 3);
      expect(router.state.fresh).toBe(leave);
      expect([place.go.mock.calls.length, vi.getTimerCount()]).toEqual([6, 0]);
    });
    it(`a #section link in a page that loads, two steps back (${name})`, async () => {
      const { place, router, form, seen, now, page, asked } = start();
      router.go('/slow');
      await wait(3100);
      router.go('/a');
      router.go('/form');
      place.go(-2);
      await wait(20);
      Object.assign(form, { dirty: true, leave });
      seen.length = 0;
      place.add('/slow#s');
      await wait(5100);
      expect(new Set(seen)).toEqual(new Set(['form']));
      await wait(5000);
      expect(asked()).toEqual(['/slow#s']);
      expect(now()).toEqual(leave ? page('/slow#s', 'slow') : page('/form', 'form'));
      expect(vi.getTimerCount()).toBe(0);
    });
    it(`another page by location.replace() is what it asks about (${name})`, async () => {
      const { place, router, form, now, page, asked } = start({}, hash);
      router.go('/a');
      router.go('/form');
      Object.assign(form, { dirty: true, leave });
      place.replace('#/c');
      await wait(10_000);
      expect(asked()).toEqual(['/c']);
      expect(now()).toEqual(leave ? page('/c', 'c') : page('/form', 'form'));
      expect(vi.getTimerCount()).toBe(0);
    });
  }
  it('someone who agreed to leave does, also when the browser forgets the move, and is asked the next time', async () => {
    let goes = 0;
    // The first is Back, the second our return, the third the one after the answer.
    const { router, form, now, page, asked } = start({ lost: () => ++goes === 3 });
    router.go('/a');
    router.go('/form');
    Object.assign(form, { dirty: true, leave: true });
    router.back();
    await wait(5000);
    expect(now()).toEqual(page('/a', 'a'));
    expect([asked(), vi.getTimerCount()]).toEqual([['/a'], 0]);
    router.go('/form');
    form.dirty = true;
    form.leave = false;
    router.back();
    await wait(5000);
    expect(now()).toEqual(page('/form', 'form'));
  });
  it('someone who agreed to go Forward does, also when that place cannot be found again', async () => {
    const { place, router, form, now, page, asked } = start();
    router.go('/form');
    router.go('/c');
    place.replace('/c#x');
    router.back();
    await wait(100);
    Object.assign(form, { dirty: true, leave: true });
    place.go(1);
    await wait(10_000);
    expect(now()).toEqual(page('/c#x', 'c'));
    expect([asked(), vi.getTimerCount()]).toEqual([['/c#x'], 0]);
    form.leave = false;
    router.back();
    await wait(10_000);
    expect(now()).toEqual(page('/c#x', 'c'));
  });
  it('Back after a location.replace() asks at once when this is the last page of the history', async () => {
    const { place, router, form, now, page, asked } = start();
    router.go('/a');
    router.go('/form');
    place.replace('/form#x');
    expect(router.state.position).toBe(3);
    form.dirty = true;
    router.back();
    await wait(100);
    expect(asked()).toEqual(['/a']);
    expect(now()).toEqual(page('/form#x', 'form'));
    expect([place.go.mock.calls.length, vi.getTimerCount()]).toEqual([2, 0]);
  });
  it('an address typed after the # is a new place, also after Back', async () => {
    const { place, router } = start({}, hash);
    router.go('/a');
    router.go('/form');
    router.back();
    await wait(100);
    place.add('#/c');
    expect(router.state.position).toBe(3);
    place.add('#/form');
    expect(router.state.position).toBe(4);
  });
  it('go() with replace on the way back to the page opens it, in the place of the page', async () => {
    for (const takes of [5, 300]) {
      const { place, router, form, now, page } = start({ takes });
      router.go('/a');
      router.go('/form');
      form.dirty = true;
      router.back();
      await wait(takes + 1);
      form.dirty = false;
      router.go('/c', { replace: true });
      await wait(10_000);
      expect(now()).toEqual(page('/c', 'c'));
      expect(place.addresses()).toEqual(['/', '/a', '/c']);
      expect(vi.getTimerCount()).toBe(0);
    }
  });
  it('go() on the way back to the page opens it, after the page', async () => {
    for (const takes of [5, 300]) {
      const { place, router, form, now, page } = start({ takes });
      router.go('/a');
      router.go('/form');
      form.dirty = true;
      router.back();
      await wait(takes + 1);
      form.dirty = false;
      router.go('/c');
      await wait(10_000);
      expect(now()).toEqual(page('/c', 'c'));
      expect(place.addresses()).toEqual(['/', '/a', '/form', '/c']);
    }
  });
  it('reload() on the way back to the page does not leave it', async () => {
    const { router, form, now, page, asked } = start({ takes: 20 });
    router.go('/a');
    router.go('/form');
    form.dirty = true;
    router.back();
    await wait(25);
    router.reload();
    await wait(5000);
    expect(now()).toEqual(page('/form', 'form'));
    expect(asked()).toEqual(['/a']);
  });
  it('asks once when a move takes 300 ms, and tries again when one was lost', async () => {
    for (const lost of [0, 1, 4]) {
      let left = 0;
      const { place, router, form, now, page, asked } = start({ takes: 300, lost: () => left-- > 0 });
      router.go('/a');
      router.go('/form');
      router.go('/c');
      router.back();
      await wait(400);
      form.dirty = true;
      place.go(-1);
      left = lost;
      await wait(10_000);
      expect([asked(), ...now()]).toEqual([['/a'], ...page('/form', 'form')]);
      expect(place.addresses()).toEqual(['/', '/a', '/form', '/c']);
      expect(vi.getTimerCount()).toBe(0);
      // It counts from the start again.
      place.go(1);
      left = 4;
      await wait(10_000);
      expect([asked(), ...now()]).toEqual([['/a', '/c'], ...page('/form', 'form')]);
      expect(place.addresses()).toEqual(['/', '/a', '/form', '/c']);
      router.stop();
    }
  });
  it('two at once, with a page after this one: asks once, about the first, also when moves are slow', async () => {
    for (const takes of [5, 150, 300, 900]) {
      const { place, router, form, now, page, asked } = start({ takes });
      router.go('/a');
      router.go('/form');
      router.go('/c');
      router.back();
      await wait(1000);
      form.dirty = true;
      place.go(-1);
      await wait(2);
      place.go(-1);
      await wait(12_000);
      expect([takes, asked(), ...now()]).toEqual([takes, ['/a'], ...page('/form', 'form')]);
      expect([place.addresses(), vi.getTimerCount()]).toEqual([['/', '/a', '/form', '/c'], 0]);
      router.stop();
    }
  });
  it('two at once, and the browser forgets our return: it is back soon', async () => {
    let gos = 0;
    // The third is ours.
    const { place, router, form, now, page, asked } = start({ lost: () => ++gos === 3 });
    router.go('/a');
    router.go('/form');
    form.dirty = true;
    place.go(-1);
    await wait(2);
    place.go(-1);
    await wait(500);
    expect([asked(), ...now()]).toEqual([['/a'], ...page('/form', 'form')]);
  });
  it('a link that takes the place of the page while it returns there', async () => {
    const { place, router, form, now, page, asked } = start({}, hash);
    router.go('/a');
    router.go('/form');
    form.dirty = true;
    router.back();
    await wait(6);
    place.add('#/c');
    await wait(10_000);
    expect([asked(), ...now()]).toEqual([['/a'], ...page('/form', 'form')]);
    expect(place.addresses()).toEqual(['/', '/#/a', '/#/c', '/#/form']);
  });
  it('never go(0): when it is there and the news is late, it asks', async () => {
    const history = memory('/');
    const listen = history.listen;
    let slow = 0;
    history.listen = (tell) => listen((added) => (slow ? setTimeout(() => tell(added), slow) : tell(added)));
    const move = vi.spyOn(history, 'move');
    const routes = [route('/', { view: 'home' }), route('/a', { view: 'a' })] as const;
    const router = createRouter({ history, routes });
    router.go('/a');
    const ask = vi.fn(() => false);
    router.block(() => true, ask);
    slow = 1500;
    router.back();
    await wait(10_000);
    expect([ask.mock.calls.length, history.get(), views(router.state)]).toEqual([1, '/a', 'a']);
    expect(move.mock.calls).toEqual([[-1], [1]]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('a new address is fresh, also after a question', async () => {
    const { place, router, form } = start({}, hash);
    place.add('#/a');
    expect([router.state.location.href, router.state.fresh]).toEqual(['/a', true]);
    Object.assign(form, { dirty: true, leave: true });
    place.add('#/c');
    await wait(100);
    expect([router.state.location.href, router.state.fresh]).toEqual(['/c', true]);
    router.back();
    await wait(100);
    expect([router.state.location.href, router.state.fresh]).toEqual(['/a', false]);
  });
});

describe('Back while a page is blocked: page and address agree', () => {
  const routes = [
    route('/', { view: 'home' }),
    route('/slow', { view: 'slow', load: () => new Promise((done) => setTimeout(done, 100)) }),
    route('/form', { view: 'form' }),
    route('/other', { view: 'other' }),
  ] as const;
  for (const [kind, history] of [
    ['memory', () => memory('/')],
    ['late', () => late('/')],
    ['lossy', () => late('/', true)],
  ] as const)
    for (const leave of [false, true]) {
      const start = () => {
        const place = history();
        const router = createRouter({ history: place, routes });
        const form = { dirty: false };
        const ask = vi.fn(async () => {
          await new Promise((done) => setTimeout(done, 300));
          return leave;
        });
        router.block(() => form.dirty, ask);
        const both = () => [place.get(), views(router.state), router.state.status];
        return { router, form, ask, both };
      };
      it(`asked while a page reached with Back loads (${kind}, ${leave ? 'leave' : 'stay'})`, async () => {
        const { router, form, both } = start();
        router.go('/slow');
        await vi.advanceTimersByTimeAsync(200);
        router.go('/form');
        router.back();
        await vi.advanceTimersByTimeAsync(20);
        form.dirty = true;
        router.back();
        await vi.advanceTimersByTimeAsync(2000);
        expect(both()).toEqual(leave ? ['/', 'home', 'idle'] : ['/form', 'form', 'idle']);
      });
      it(`asked while a page reached with go() loads (${kind}, ${leave ? 'leave' : 'stay'})`, async () => {
        const { router, form, both } = start();
        router.go('/form');
        router.go('/slow');
        await vi.advanceTimersByTimeAsync(10);
        form.dirty = true;
        router.back();
        await vi.advanceTimersByTimeAsync(2000);
        expect(both()).toEqual(leave ? ['/', 'home', 'idle'] : ['/form', 'form', 'idle']);
      });
      it(`two at once (${kind}, ${leave ? 'leave' : 'stay'})`, async () => {
        const { router, form, ask, both } = start();
        router.go('/slow');
        await vi.advanceTimersByTimeAsync(200);
        router.go('/form');
        form.dirty = true;
        router.back();
        router.back();
        await vi.advanceTimersByTimeAsync(2000);
        expect(ask).toHaveBeenCalled();
        const [address, view, status] = both();
        expect([address, status]).toEqual([view === 'home' ? '/' : `/${view}`, 'idle']);
        expect(view === 'form').toBe(!leave);
      });
    }
  const blocked = () => {
    const history = late('/');
    const router = createRouter({ history, routes });
    router.go('/form');
    const form = { dirty: true };
    const answers: ((leave: boolean) => void)[] = [];
    router.block(
      () => form.dirty,
      () => new Promise((done) => void answers.push(done)),
    );
    const both = () => [history.get(), views(router.state)];
    return { history, router, form, answers, both };
  };
  it('a second Back asks again, and the answer to the first no longer counts', async () => {
    const { history, router, answers, both } = blocked();
    const move = vi.spyOn(history, 'move');
    router.back();
    await vi.advanceTimersByTimeAsync(100);
    expect(answers.length).toBe(1);
    router.back();
    // It has arrived there, and is on its way back to the page.
    await vi.advanceTimersByTimeAsync(5);
    answers[0]?.(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect([answers.length, ...both()]).toEqual([2, '/form', 'form']);
    answers[1]?.(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect([answers.length, ...both()]).toEqual([2, '/form', 'form']);
    // In a browser `go(0)` loads the page again.
    expect(move).not.toHaveBeenCalledWith(0);
  });
  it('a move, or stop(), on the way back to the page ends that way', async () => {
    for (const end of ['go', 'stop'] as const) {
      const { history, router, form, both } = blocked();
      router.back();
      await vi.advanceTimersByTimeAsync(5);
      const move = vi.spyOn(history, 'move');
      form.dirty = false;
      if (end === 'go') router.go('/other');
      else router.stop();
      await vi.advanceTimersByTimeAsync(2000);
      expect(move).not.toHaveBeenCalled();
      if (end === 'go') expect(both()).toEqual(['/other', 'other']);
    }
  });
  it('stop() ends an open question', async () => {
    const history = memory('/');
    const router = createRouter({ history, routes });
    const answer = later<boolean>();
    router.block(
      () => true,
      () => answer.promise,
    );
    router.go('/form');
    router.stop();
    answer.done(true);
    await settle();
    expect([history.get(), views(router.state)]).toEqual(['/', 'home']);
  });
});

it('page, data and address agree after any mix of moves', async () => {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  for (let round = 0; round < 300; round++) {
    const kind = round % 5;
    let losing = false;
    const place = kind > 2 ? tab({ lost: () => losing && next(3) === 0 }) : undefined;
    const history = place ? hash() : kind ? late('/', kind === 1) : memory('/');
    const router = createRouter({
      history,
      pending: 'wait',
      pendingAfter: 20,
      error: 'failed',
      notFound: { view: 'none' },
      routes: [
        route('/', { view: 'home' }),
        route('/s/:shop', {
          load: async ({ params }) => {
            await wait(next(50));
            if (params.shop === '3') throw new Error('down');
            return params.shop;
          },
          children: [
            route('/o/:id', {
              before: async ({ params }) => {
                await wait(next(3) * 5);
                if (params.id === '3') throw redirect('/s/:shop', { params: { shop: params.shop ?? '' } });
              },
              load: async ({ params, parent }) => {
                if (next(2)) await parent;
                await wait(next(50));
                if (params.id === '2') throw notFound();
                return `${params.shop}/${params.id}`;
              },
            }),
          ],
        }),
      ],
    });
    const agree = (where: string) => {
      const { status, location, matches, params, code } = router.state;
      expect(status, where).toBe('idle');
      expect(location.href, where).toBe(history.get());
      expect(vi.getTimerCount(), where).toBe(0);
      if (place) expect(place.go).not.toHaveBeenCalledWith(0);
      expect(location.pathname).not.toMatch(/o\/3$/);
      if (params.shop === undefined) expect(matches.map((m) => m.view)).toEqual(['home']);
      else if (params.shop === '3') expect(matches.map((m) => m.view)).toEqual(['failed']);
      else {
        const wanted = [
          params.shop,
          ...(params.id ? [params.id === '2' ? undefined : `${params.shop}/${params.id}`] : []),
        ];
        expect(matches.map((m) => m.data)).toEqual(wanted);
        expect(code).toBe(params.id === '2' ? 404 : 200);
      }
    };
    let unsaved = false;
    const unblock = router.block(
      () => unsaved,
      async () => {
        await wait(next(30));
        return next(2) === 0;
      },
    );
    for (let step = 0; step < 12; step++) {
      const [shop, id] = [next(4), next(4)];
      unsaved = next(3) === 0;
      for (let at = 0; at <= next(2); at++) {
        const what = next(place ? 9 : 7);
        losing = kind === 4;
        if (what === 0) router.go('/');
        else if (what === 1) router.go('/s/:shop', { params: { shop } });
        else if (what === 2) router.go('/s/:shop/o/:id', { params: { shop, id }, replace: next(2) === 0 });
        else if (what === 3) router.back();
        else if (what === 4) history.move(1);
        else if (what === 5) router.reload();
        else if (what === 6) void router.preload('/s/:shop/o/:id', { params: { shop, id } });
        else place?.[what === 7 ? 'replace' : 'add'](`#/s/${shop}${next(2) ? '#x' : ''}`);
      }
      await vi.advanceTimersByTimeAsync(next(60));
      if (next(3)) continue;
      // Nothing loads any more, and every question is answered.
      await vi.advanceTimersByTimeAsync(12_000);
      agree(`round ${round}, step ${step}`);
    }
    unblock();
    await vi.advanceTimersByTimeAsync(12_000);
    agree(`round ${round}`);
    router.stop();
  }
});

it('two routes with the same path do not share what was preloaded', async () => {
  const router = open(
    [
      route('/', { view: 'home', load: async () => 'home' }),
      route('/', {
        view: 'shell',
        load: async () => 'shell',
        children: [route('/a', { view: 'a', load: async ({ parent }) => `a in ${await parent}` })],
      }),
      route('/x', { view: 'x' }),
    ],
    '/x',
  );
  const data = async () => (await router.ready()).matches.map((m) => m.data);
  await router.preload('/');
  router.go('/a');
  expect(await data()).toEqual(['shell', 'a in shell']);
  router.go('/');
  expect(await data()).toEqual(['home']);
  router.reload();
  await router.preload('/a');
  router.go('/a');
  expect(await data()).toEqual(['shell', 'a in shell']);
});

it('the same path with the same values, in another route, loads', async () => {
  const router = open(
    [
      route('/', { load: () => 'one', children: [route('/a')] }),
      route('/', { load: () => 'two', children: [route('/b')] }),
    ],
    '/a',
  );
  await router.ready();
  router.go('/b');
  expect((await router.ready()).matches[0]?.data).toBe('two');
});

it('the parents that stay do so while a child is asked about', async () => {
  const wait = () => new Promise<void>((done) => setTimeout(done, 800));
  const router = open(
    [
      route('/', {
        view: 'shell',
        children: [route('/', { view: 'home' }), route('/a', { view: 'a', before: wait, pending: 'own' })],
      }),
    ],
    '/',
    { pending: 'wait', error: 'failed' },
  );
  const [shell] = router.state.matches;
  router.go('/a');
  await vi.advanceTimersByTimeAsync(600);
  expect(views(router.state)).toBe('shell>own');
  expect(router.state.matches[0]).toBe(shell);
  // What to show when drawing the pending view fails.
  expect(router.state.matches[1]).toMatchObject({ status: 'pending', errorView: 'failed' });
  await vi.advanceTimersByTimeAsync(600);
  expect(views(router.state)).toBe('shell>a');
});

it('preload does not take a page that failed for one that is there', async () => {
  let works = false;
  const load = vi.fn(async () => {
    if (!works) throw new Error('down');
    return 'tea';
  });
  const router = open([route('/', { load, error: 'failed' }), route('/x')]);
  await router.ready();
  works = true;
  await router.preload('/');
  expect(load).toHaveBeenCalledTimes(2);
});

it('an error view that a parent brings later is inherited, and the route its own goes first', async () => {
  const fails = () => Promise.reject(new Error('down'));
  const router = open(
    [
      route('/p', {
        lazy: async () => ({ view: 'p', error: 'from the file' }),
        children: [route('/c', { load: fails }), route('/d', { load: fails, error: 'own' })],
      }),
      route('/q', { load: fails, error: 'own', lazy: async () => ({ error: 'from the file' }) }),
      route('/r', { lazy: async () => ({ load: fails, error: 'from the file' }) }),
      route('/s', { view: 's', lazy: async () => ({ error: 'from the file' }) }),
    ],
    '/p/c',
    { error: 'last' },
  );
  const seen = async () => views(await router.ready());
  expect(await seen()).toBe('p>from the file');
  router.go('/p/d');
  expect(await seen()).toBe('p>own');
  router.go('/q');
  expect(await seen()).toBe('own');
  router.go('/r');
  expect(await seen()).toBe('from the file');
  router.go('/s');
  expect((await router.ready()).matches[0]?.errorView).toBe('from the file');
});

it('query values that are not plain JSON are an error that names the route', async () => {
  for (const value of [new Set(['a']), new Map(), 1n]) {
    const router = open([route('/tags', { search: () => ({ tags: value }), error: 'failed' })], '/tags');
    expect(views(router.state)).toBe('failed');
    expect(String(router.state.matches[0]?.error)).toContain('"tags" of "/tags" must be plain JSON');
    // The error view gets what can be compared.
    expect([router.state.search, router.state.matches[0]?.search]).toEqual([{}, {}]);
  }
  const load = vi.fn();
  const day = route('/', { search: (q) => ({ day: new Date(q.get('day') ?? 0) }), load });
  const router = open([day], '/?day=2026-01-01');
  await router.ready();
  router.visit('/?day=2026-01-02');
  await router.ready();
  expect(load).toHaveBeenCalledTimes(2);
});

it('a title that throws shows the error view, with and without something to load', async () => {
  const title = () => {
    throw new Error('no title');
  };
  for (const load of [undefined, async () => 1]) {
    const history = memory('/');
    const router = open([route('/', { view: 'home' }), route('/a', { view: 'a', title, load, error: 'failed' })], '/', {
      history,
    });
    router.go('/a');
    const state = await router.ready();
    expect([views(state), state.location.href, history.get()]).toEqual(['failed', '/a', '/a']);
  }
});

it('a preload that fails after its page opened is tried once more', async () => {
  const answers = [later(), later()];
  let n = 0;
  const load = vi.fn(() => (answers[n++] as (typeof answers)[0]).promise);
  const router = open([route('/', {}), route('/a', { view: 'a', load, error: 'failed' })]);
  void router.preload('/a');
  await settle();
  router.go('/a');
  await settle();
  answers[0]?.fail(new Error('net'));
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
  answers[1]?.done('tea');
  const state = await router.ready();
  expect([views(state), state.matches[0]?.data]).toEqual(['a', 'tea']);
});

it('a preload that fails after the person moved on is not tried again', async () => {
  const answer = later();
  const load = vi.fn(() => answer.promise);
  const router = open([route('/', { view: 'home' }), route('/a', { load })]);
  void router.preload('/a');
  await settle();
  router.go('/a');
  await settle();
  router.go('/');
  answer.fail(new Error('net'));
  await settle();
  expect(load).toHaveBeenCalledOnce();
});

it('a guard that moves on from a listener does so once', async () => {
  for (const load of [undefined, async () => 1]) {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    vi.stubGlobal('document', {});
    let user = true;
    const router = open(
      [
        route('/in', { view: 'in', load }),
        route('/', { view: 'home' }),
        route('/slow', { load: () => new Promise(() => {}) }),
      ],
      '/',
    );
    let news = 0;
    router.subscribe((state) => {
      news++;
      if (!user && state.location.pathname !== '/in') router.go('/in');
    });
    // One after it, that does not hear of what is over by then.
    router.subscribe(() => {});
    user = false;
    router.go('/slow');
    expect(views(await router.ready())).toBe('in');
    expect([report.mock.calls.length, news]).toEqual([0, 2]);
    // What a listener did changes nothing for a later move.
    user = true;
    router.go('/slow');
    news = 0;
    router.go('/');
    expect([views(router.state), news]).toEqual(['home', 2]);
  }
});

it('the notFound page has a title', async () => {
  const router = open(
    [
      route('/', { title: 'Shop' }),
      route('/a', {
        title: 'A',
        load: () => {
          throw notFound();
        },
      }),
    ],
    '/nope',
    { notFound: { view: 'none', title: 'Not here' } },
  );
  expect(router.state.title).toBe('Not here');
  router.go('/');
  expect(router.state.title).toBe('Shop');
  router.go('/a');
  expect((await router.ready()).title).toBe('Not here');
});

it('a move that was cancelled does nothing more', async () => {
  // A listener that moves on as soon as it hears of the move.
  const load = vi.fn();
  const router = open([route('/', { view: 'home' }), route('/a', { load }), route('/b', { view: 'b' })]);
  const stop = router.subscribe(({ status }) => {
    if (status !== 'loading') return;
    stop();
    router.go('/b');
  });
  router.go('/a');
  await vi.advanceTimersByTimeAsync(1000);
  expect([load.mock.calls.length, views(router.state)]).toEqual([0, 'b']);

  // Nor does the next question.
  const first = later<void>();
  const second = vi.fn();
  const asked = open([
    route('/', { view: 'home' }),
    route('/p', { before: () => first.promise, children: [route('/c', { before: second })] }),
    route('/b', { view: 'b' }),
  ]);
  asked.go('/p/c');
  asked.go('/b');
  first.done();
  await settle();
  expect(second).not.toHaveBeenCalled();
});

it('a page with nothing to load, left as soon as it is asked for, does not show after all', async () => {
  const history = memory('/');
  const router = open(
    [route('/', { view: 'home' }), route('/slow', { load: () => new Promise(() => {}) }), route('/a'), route('/b')],
    '/',
    { history },
  );
  router.go('/slow');
  const stop = router.subscribe(() => {
    stop();
    router.go('/b');
  });
  router.go('/a');
  await settle();
  expect([router.state.location.pathname, history.get(), history.position()]).toEqual(['/b', '/b', 1]);
});

it('a load that was cancelled is not reported as an error', async () => {
  const report = vi.fn();
  vi.stubGlobal('reportError', report);
  vi.stubGlobal('document', {});
  const answer = later();
  const router = open([route('/', { view: 'home' }), route('/a', { load: () => answer.promise })]);
  router.go('/a');
  await settle();
  router.go('/');
  answer.fail(new Error('aborted'));
  await settle();
  expect(report).not.toHaveBeenCalled();
});

it('an address that did not change place is not a move of ours', () => {
  const history = memory('/');
  const move = vi.spyOn(history, 'move');
  let changed = (_?: boolean) => {};
  const listen = history.listen;
  history.listen = (tell) => listen((changed = tell));
  const router = open([route('/', { view: 'home' })], '/', { history });
  router.block(() => true);
  // Firefox says so when a link to the same `#section` is used again. `history.go(0)` would reload the page.
  changed();
  expect(move).not.toHaveBeenCalled();
});
