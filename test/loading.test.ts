import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AnyRoute,
  createRouter,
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
    expect([views(state), state.found, state.status]).toEqual(['orders>missing', false, 'idle']);
  });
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
  expect(state.found).toBe(true);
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

it('page, data and address agree after any mix of moves', async () => {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  for (let round = 0; round < 300; round++) {
    const history = memory('/');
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
      const what = next(7);
      unsaved = next(4) === 0;
      if (what === 0) router.go('/');
      else if (what === 1) router.go('/s/:shop', { params: { shop } });
      else if (what === 2) router.go('/s/:shop/o/:id', { params: { shop, id }, replace: next(2) === 0 });
      else if (what === 3) router.back();
      else if (what === 4) history.move(1);
      else if (what === 5) router.reload();
      else void router.preload('/s/:shop/o/:id', { params: { shop, id } });
      await vi.advanceTimersByTimeAsync(next(60));
    }
    unblock();
    await vi.advanceTimersByTimeAsync(2000);
    const { status, location, matches, params, found } = router.state;
    expect(status).toBe('idle');
    expect(location.href, `round ${round}`).toBe(history.get());
    expect(location.pathname).not.toMatch(/o\/3$/);
    if (params.shop === undefined) expect(matches.map((m) => m.view)).toEqual(['home']);
    else if (params.shop === '3') expect(matches.map((m) => m.view)).toEqual(['failed']);
    else {
      const wanted = [
        params.shop,
        ...(params.id ? [params.id === '2' ? undefined : `${params.shop}/${params.id}`] : []),
      ];
      expect(matches.map((m) => m.data)).toEqual(wanted);
      expect(found).toBe(params.id !== '2');
    }
    router.stop();
  }
});
