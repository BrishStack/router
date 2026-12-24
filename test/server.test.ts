// The core on a server: nothing here has a `window` or a `document`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type AnyRoute,
  afterMove,
  createRouter,
  type Match,
  memory,
  notFound,
  pageData,
  type RouterOptions,
  type RouterState,
  redirect,
  route,
} from '../src/core/index.js';

type More = Partial<Omit<RouterOptions<readonly AnyRoute[]>, 'routes'>>;
const open = <const R extends readonly AnyRoute[]>(routes: R, address = '/', more: More = {}) =>
  createRouter({ routes, history: memory(address), ...more });
const answer = (routes: readonly AnyRoute[], address?: string, more?: More) => open(routes, address, more).ready();
const views = (state: RouterState) => state.matches.map((m) => m.view).join('>');
const boom = () => {
  throw new Error('secret: the password of the database');
};
const never = () => new Promise<never>(() => {});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('there is no DOM here, and nothing asks for one', () => {
  expect([typeof window, typeof document]).toEqual(['undefined', 'undefined']);
  const router = open([route('/', { view: 'home' })]);
  expect(router.href('/', { hash: 'top' })).toBe('/#top');
  afterMove(router)();
  router.block(() => true)();
  router.stop();
});

describe('state.code', () => {
  const shell = (children: readonly AnyRoute[]) => [route('/', { view: 'shell', error: 'failed', children })];
  const missing = { notFound: { view: 'missing' } };
  it('is 200 for a page, and 404 for none', async () => {
    expect((await answer([route('/')])).code).toBe(200);
    expect((await answer([route('/')], '/nope')).code).toBe(404);
    expect((await answer([route('/')], '/%zz')).code).toBe(404);
    expect((await answer([route('/')], '/', { base: '/app' })).code).toBe(404);
  });
  it('is 404 for notFound() inside a layout, which stays', async () => {
    const load = () => {
      throw notFound();
    };
    const state = await answer(shell([route('/a', { load })]), '/a', missing);
    expect([state.code, views(state)]).toEqual([404, 'shell>missing']);
  });
  it('is 500 for a child that fails in a good parent, with an error view or without', async () => {
    const state = await answer(shell([route('/a', { load: boom })]), '/a');
    expect([state.code, views(state)]).toEqual([500, 'shell>failed']);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await answer([route('/', { load: boom })])).code).toBe(500);
    expect((await answer([route('/', { search: boom })])).code).toBe(500);
    expect((await answer([route('/', { lazy: boom as never })])).code).toBe(500);
    expect(error).toHaveBeenCalledTimes(3);
  });
  it('is 500 when a parent fails, although the page inside it is not there', async () => {
    const before = () => {
      throw notFound();
    };
    const routes = [route('/a', { load: boom, error: 'failed', children: [route('/b', { before })] })];
    expect((await answer(routes, '/a/b', missing)).code).toBe(500);
  });
  it('follows the page in the browser too', async () => {
    const router = open([route('/', { view: 'home' }), route('/a', { load: boom, error: 'failed' })]);
    router.go('/a');
    expect((await router.ready()).code).toBe(500);
    router.go('/');
    expect((await router.ready()).code).toBe(200);
  });
});

describe('state.redirected', () => {
  const to = (path: '/' | '/b' | '/c' | '/gone', more?: object) => () => {
    throw redirect(path, more as never);
  };
  it('is where the first page was sent, with base, query and hash', async () => {
    const routes = [route('/a', { before: to('/b', { search: { next: '/a b' }, hash: 'top' }) }), route('/b')];
    expect((await answer(routes, '/app/a', { base: '/app' })).redirected).toBe('/app/b?next=%2Fa+b#top');
    expect((await answer(routes, '/b')).redirected).toBe(undefined);
  });
  it('is the last of a chain, also when that page fails or is not there', async () => {
    const routes = [route('/a', { load: to('/b') }), route('/b', { before: to('/c') })];
    const failing = await answer([...routes, route('/c', { load: boom, error: 'failed' })], '/a');
    expect([failing.redirected, failing.code]).toEqual(['/c', 500]);
    const gone = await answer(
      [route('/a', { load: to('/gone') }), route('/gone', { load: () => Promise.reject(notFound()) })],
      '/a',
    );
    expect([gone.redirected, gone.code]).toEqual(['/gone', 404]);
  });
  it('is not there for a loop, or a path that no route has: those are a 500', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const loop = await answer(
      [route('/a', { before: to('/b') }), route('/b', { before: to('/c') }), route('/c', { before: to('/b') })],
      '/a',
    );
    expect([loop.redirected, loop.code]).toEqual([undefined, 500]);
    const wrong = await answer([route('/a', { before: to('/gone') })], '/a');
    expect([wrong.redirected, wrong.code]).toEqual([undefined, 500]);
    expect(error).toHaveBeenCalledTimes(2);
  });
  it('is about the first page only', async () => {
    const router = open([
      route('/', { before: to('/b') }),
      route('/b'),
      route('/c', { before: to('/b') }),
      route('/d'),
    ]);
    expect((await router.ready()).redirected).toBe('/b');
    router.go('/d');
    expect((await router.ready()).redirected).toBe(undefined);
    router.go('/c');
    const { redirected, location } = await router.ready();
    expect([redirected, location.pathname]).toEqual([undefined, '/b']);
  });
});

describe('pageData', () => {
  /** The routes as a server has them, then as the browser does: `load` tells how often it runs. */
  async function both(data: unknown, address = '/a/1', other = address, more: More = {}) {
    const load = vi.fn((): unknown => 'loaded again');
    const routes = (load: () => unknown) => [
      route('/a/:id', { view: 'a', pending: 'wait', search: (q) => ({ page: q.get('page') ?? '1' }), load }),
      route('/b/:id', { view: 'b', load }),
    ];
    const server = open(
      routes(() => data),
      address,
      more,
    );
    await server.ready();
    const text = pageData(server);
    const router = open(routes(load), other, { ...more, data: text });
    return { text, load, router, state: router.state };
  }
  it('gives the browser its first page at once: no load, no waiting, nothing pending', async () => {
    const data = { name: 'Tea', tags: ['a', null, { b: 1.5 }], none: null, yes: true };
    const { state, load, router } = await both(data, '/a/1?page=2');
    expect([state.status, state.code, views(state), state.matches[0]?.data]).toEqual(['idle', 200, 'a', data]);
    expect(load).not.toHaveBeenCalled();
    // From there on it is a page like any other.
    router.reload();
    expect((await router.ready()).matches[0]?.data).toBe('loaded again');
  });
  it('takes the text, or what JSON.parse gives', async () => {
    const { text } = await both('tea');
    const load = vi.fn(() => 'loaded again');
    const router = open([route('/a/:id', { search: () => ({ page: '1' }), load })], '/a/1', { data: JSON.parse(text) });
    expect([router.state.matches[0]?.data, load.mock.calls.length]).toEqual(['tea', 0]);
  });
  it('cannot end the script it is in, and arrives as it was', async () => {
    const data = { '</script>': '</script><script>alert(1)</script><!-- \u2028 \u2029 \ud800 \0 é' };
    const { text, state } = await both(data);
    expect(text).not.toMatch(/[<\u2028\u2029]/);
    expect(state.matches[0]?.data).toEqual(data);
  });
  it('keeps prototype keys as plain fields, in data, params and query values', async () => {
    const data = JSON.parse('{"__proto__":{"admin":true},"constructor":1}');
    const { state, load } = await both(data, '/a/__proto__?page=__proto__');
    const got = state.matches[0]?.data as Record<string, unknown>;
    expect(Object.keys(got)).toEqual(['__proto__', 'constructor']);
    expect([got.admin, ({} as Record<string, unknown>).admin]).toEqual([undefined, undefined]);
    expect(load).not.toHaveBeenCalled();
  });
  it('keeps a load that gave nothing', async () => {
    const { state, load } = await both(undefined);
    expect([state.status, state.matches[0]?.data, load.mock.calls.length]).toEqual(['idle', undefined, 0]);
  });
  it.each([
    ['another param', '/a/1', '/a/2'],
    ['another query value', '/a/1', '/a/1?page=2'],
    ['a query that the route does not know', '/a/1', '/a/1?ref=mail'],
    ['another route', '/a/1', '/b/1'],
  ])('is ignored for %s', async (_, address, other) => {
    const { state, load, router } = await both('tea', address, other);
    expect(state.status).toBe('loading');
    expect((await router.ready()).matches[0]?.data).toBe('loaded again');
    expect(load).toHaveBeenCalledOnce();
  });
  it('a hash, which no server sees, makes no difference; neither does base', async () => {
    const { state } = await both('tea', '/app/a/1', '/app/a/1#top', { base: '/app' });
    expect([state.matches[0]?.data, state.location.hash]).toEqual(['tea', '#top']);
  });
  it('is ignored when the routes are others by now', async () => {
    const server = open(
      [route('/', { children: [route('/a/b', { load: () => 'child' })], load: () => 'top' })],
      '/a/b',
    );
    await server.ready();
    const load = vi.fn(() => 'loaded again');
    // The same number of routes, at the same address, with the same params. The inner one is the same page.
    const router = open([route('/a', { load, children: [route('/b', { load })] })], '/a/b', { data: pageData(server) });
    expect((await router.ready()).matches.map((m) => m.data)).toEqual(['loaded again', 'child']);
  });
  it.each([
    '',
    '{',
    'null',
    '0',
    '[]',
    '{}',
    '["/a/1"]',
    '["/a/1",null]',
    '["/a/1",[null]]',
    '["/a/1",[[]]]',
    null,
    undefined,
    5,
    {},
    [],
  ])('is ignored when it is damaged: %j', async (data) => {
    const load = vi.fn(() => 'loaded');
    const router = open([route('/a/:id', { load })], '/a/1', { data });
    expect((await router.ready()).matches[0]?.data).toBe('loaded');
  });
  it('is ignored when the title cannot be made of it', async () => {
    const server = open([route('/', { load: () => null })]);
    await server.ready();
    const title = (tea: { name: string }) => tea.name;
    const router = open([route('/', { load: () => ({ name: 'Tea' }), title })], '/', { data: pageData(server) });
    expect((await router.ready()).title).toBe('Tea');
  });
  it('never has an error in it; only what failed loads again', async () => {
    const top = vi.fn(() => 'top');
    const inner = vi.fn(boom);
    const routes = [
      route('/', { view: 'shell', error: 'failed', load: top, children: [route('/a', { view: 'a', load: inner })] }),
    ];
    const server = open(routes, '/a');
    await server.ready();
    const data = pageData(server);
    expect(data).not.toContain('secret');
    inner.mockImplementation((() => 'better') as never);
    const router = open(routes, '/a', { data });
    const state = await router.ready();
    expect([state.code, views(state), state.matches.map((m) => m.data)]).toEqual([200, 'shell>a', ['top', 'better']]);
    expect([top.mock.calls.length, inner.mock.calls.length]).toEqual([1, 2]);
  });
  it('a page that is not there loads again, its layout does not', async () => {
    const top = vi.fn(() => 'top');
    const inner = vi.fn(() => Promise.reject(notFound()));
    const routes = [route('/', { view: 'shell', load: top, children: [route('/a', { load: inner })] })];
    const more = { notFound: { view: 'missing' } };
    const server = open(routes, '/a', more);
    await server.ready();
    const state = await answer(routes, '/a', { ...more, data: pageData(server) });
    expect([state.code, views(state), top.mock.calls.length, inner.mock.calls.length]).toEqual([
      404,
      'shell>missing',
      1,
      2,
    ]);
  });
  it('before the page is there it has only what is', () => {
    const server = open([route('/', { load: never })]);
    expect(pageData(server)).toBe('["/",[]]');
    server.stop();
  });

  class Money {
    constructor(readonly amount: number) {}
  }
  class Teas extends Array<string> {}
  const hidden = Object.defineProperty({ name: 'Tea' }, 'toJSON', { value: () => 'other' });
  const inherited = Object.assign(Object.create(Object.assign(Object.create(null), { toJSON: () => 1 })), { a: 1 });
  const cycle: Record<string, unknown> = {};
  cycle.self = { again: cycle };
  it.each([
    ['a Date', { at: new Date(0) }, 'data.at', /toISOString/],
    ['a Date alone', new Date(0), 'data', /toISOString/],
    ['a Map', { a: [1, new Map()] }, 'data.a[1]', /Map/],
    ['a Set', new Set(), 'data', /Set/],
    ['a class', { price: new Money(5) }, 'data.price', /Money/],
    ['a bigint', { n: 1n }, 'data.n', /bigint/],
    ['a function', { f: () => 1 }, 'data.f', /function/],
    ['a symbol', { s: Symbol('x') }, 'data.s', /symbol/],
    ['undefined in an object', { a: { b: undefined } }, 'data.a.b', /undefined/],
    ['undefined in a list', [1, undefined], 'data[1]', /undefined/],
    ['a hole in a list', new Array(1), 'data[0]', /undefined/],
    ['a list with a field', Object.assign([1], { total: 1 }), 'data', /list/],
    ['a field with a symbol for its name', { [Symbol('x')]: 1 }, 'data', /symbol/],
    ['NaN', { a: { 'b c': Number.NaN } }, 'data.a["b c"]', /NaN/],
    ['-0', { n: -0 }, 'data.n', /-0/],
    ['a list of a class', Teas.of('Assam'), 'data', /Teas/],
    ['a toJSON', { toJSON: () => 1 }, 'data', /toJSON/],
    ['a hidden toJSON', { tea: hidden }, 'data.tea', /toJSON/],
    ['an inherited toJSON', [inherited], 'data[0]', /toJSON/],
    ['a list with a toJSON', { a: Object.defineProperty([1], 'toJSON', { value: () => 1 }) }, 'data.a', /toJSON/],
    ['Infinity', [Number.POSITIVE_INFINITY], 'data[0]', /Infinity/],
    ['a cycle', cycle, 'data.self.again', /itself/],
    ['a promise', { later: Promise.resolve(1) }, 'data.later', /Promise/],
  ])('refuses %s, and names the route and the field', async (_, data, field, kind) => {
    const server = open([route('/', { children: [route('/a/:id', { load: () => data })] })], '/a/1');
    await server.ready();
    let message = '';
    try {
      pageData(server);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(kind);
    expect(message).toContain(`${field} `);
    expect(message).toContain('"/a/:id"');
  });
  it('refuses an Error, without its text', async () => {
    const server = open([route('/', { load: () => ({ problem: new TypeError('secret') }) })]);
    await server.ready();
    expect(() => pageData(server)).toThrow(/data\.problem.*TypeError/);
    expect(() => pageData(server)).not.toThrow(/secret/);
  });
  it('takes a field that is named toJSON and is data, and 0', async () => {
    const { state } = await both({ toJSON: 'yes', n: 0 });
    expect(state.matches[0]?.data).toEqual({ toJSON: 'yes', n: 0 });
  });
  it('takes the same object twice, and objects without a prototype', async () => {
    const tea = Object.assign(Object.create(null), { name: 'Tea' });
    const { state } = await both({ a: tea, b: tea });
    expect(state.matches[0]?.data).toEqual({ a: { name: 'Tea' }, b: { name: 'Tea' } });
  });
});

describe('starting from the data', () => {
  const dataOf = async (routes: readonly AnyRoute[], address?: string) => {
    const server = open(routes, address);
    await server.ready();
    return pageData(server);
  };
  it('runs before again, and shows nothing pending meanwhile', async () => {
    let allow = () => {};
    const load = vi.fn(() => 'tea');
    const make = (before: () => unknown) => [route('/', { view: 'a', pending: 'wait', before, load })];
    const data = await dataOf(make(() => {}));
    const before = vi.fn(() => new Promise<void>((done) => (allow = done)));
    const router = open(make(before), '/', { data });
    const seen: string[] = [views(router.state)];
    router.subscribe((state) => seen.push(views(state)));
    await new Promise((done) => setTimeout(done, 20));
    expect([before.mock.calls.length, router.state.status]).toEqual([1, 'loading']);
    allow();
    await router.ready();
    expect([seen, load.mock.calls.length]).toEqual([['', 'a'], 1]);
  });
  it('goes where before in the browser sends it', async () => {
    const make = (before?: () => unknown) => [
      route('/', { before, load: () => 'secret' }),
      route('/in', { view: 'in', load: () => 'form' }),
    ];
    const send = () => {
      throw redirect('/in');
    };
    const state = await answer(make(send), '/', { data: await dataOf(make()) });
    expect([state.location.pathname, state.matches.map((m) => m.data)]).toEqual(['/in', ['form']]);
  });
  it('waits for lazy code, and shows nothing pending or half until it is there', async () => {
    const load = vi.fn(() => 'tea');
    const lazy = () => Promise.resolve({ view: 'a', load, title: (data: unknown) => `About ${data}` });
    const routes = [
      route('/', { view: 'shell', pending: 'wait', load: () => 'top', children: [route('/a', { lazy })] }),
    ];
    const router = open(routes, '/a', { data: await dataOf(routes, '/a') });
    const seen = [views(router.state)];
    router.subscribe((state) => seen.push(views(state)));
    const { title } = await router.ready();
    expect([seen, title, load.mock.calls.length]).toEqual([['', 'shell>a'], 'About tea', 1]);
  });
  it('a lazy layout never shows without its view', async () => {
    let bring = (_: object) => {};
    const make = (lazy: () => Promise<object>, load: () => unknown) => [
      route('/', { lazy, children: [route('/a', { view: 'a', pending: 'wait', load })] }),
    ];
    const data = await dataOf(
      make(async () => ({ view: 'shell', load: () => 1, error: 'failed' }), boom),
      '/a',
    );
    const router = open(
      make(
        () => new Promise((done) => (bring = done)),
        () => 2,
      ),
      '/a',
      { data },
    );
    const seen = new Set([views(router.state)]);
    router.subscribe((state) => seen.add(views(state)));
    await new Promise((done) => setTimeout(done, 20));
    bring({ view: 'shell', load: boom });
    await router.ready();
    expect([...seen].filter((one) => one && !one.startsWith('shell'))).toEqual([]);
    expect(views(router.state)).toBe('shell>a');
  });
  it('lazy code that does not come is an error, as always', async () => {
    const data = await dataOf([route('/', { lazy: async () => ({ load: () => 1 }) })]);
    const lazy = () => Promise.reject(new Error('offline'));
    expect((await answer([route('/', { lazy, error: 'failed' })], '/', { data })).code).toBe(500);
  });
});

describe('many people at once', () => {
  it('200 requests with random delays never share anything', async () => {
    const later = <T>(value?: T) => new Promise<T>((done) => setTimeout(done, Math.random() * 30, value));
    /** An app as a server has it: the request goes in, and nothing is kept outside. */
    const request = async (person: number) => {
      const router = createRouter({
        history: memory(`/orders/${person}?by=${person}`),
        routes: [
          route('/', {
            before: () => later(),
            load: () => later({ person }),
            children: [
              route('/orders/:id', {
                lazy: () => later({ title: (order: unknown) => `Order ${(order as { id: string }).id}` }),
                search: (q) => ({ by: q.get('by') }),
                load: async ({ params, search, parent }) => {
                  await later();
                  if (person % 7 === 0) throw redirect('/out/:id', { params: { id: person } });
                  if (person % 5 === 0) throw notFound();
                  return { id: params.id, by: search.by, parent: await parent };
                },
              }),
              route('/out/:id', { load: ({ params }) => later(params.id), title: (id) => `Out ${id}` }),
            ],
          }),
        ],
      });
      const state = await router.ready();
      return { state, data: pageData(router) };
    };
    const answers = await Promise.all(Array.from({ length: 200 }, (_, person) => request(person)));
    for (const [person, { state, data }] of answers.entries()) {
      const id = String(person);
      const top = { person };
      const loaded = (matches: readonly Match[]) => matches.map((m) => m.data);
      if (person % 7 === 0) {
        expect([state.redirected, state.title, loaded(state.matches)]).toEqual([`/out/${id}`, `Out ${id}`, [top, id]]);
      } else if (person % 5 === 0) expect([state.code, loaded(state.matches)]).toEqual([404, [top]]);
      else {
        expect([state.code, state.title]).toEqual([200, `Order ${id}`]);
        expect(loaded(state.matches)).toEqual([top, { id, by: id, parent: top }]);
      }
      expect(JSON.parse(data)[1].map(([, one]: [string, unknown]) => one)).toEqual(loaded(state.matches));
    }
  });
});

describe('when nobody waits any more', () => {
  it('stop() ends the signal of a load that never ends, and nothing shows afterwards', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const load = (context: { signal: AbortSignal }) => {
      signal = context.signal;
      return never();
    };
    const router = open([route('/', { load, pending: 'wait' })]);
    const ready = vi.fn();
    void router.ready().then(ready);
    await vi.advanceTimersByTimeAsync(0);
    router.stop();
    expect(signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect([ready.mock.calls.length, vi.getTimerCount()]).toEqual([0, 0]);
  });
  it('leaves no timer after ready(), nor after stop() in the middle of a move', async () => {
    vi.useFakeTimers();
    const router = open([route('/', { load: () => 1 }), route('/slow', { load: never, pending: 'wait' })]);
    await router.ready();
    expect(vi.getTimerCount()).toBe(0);
    router.go('/slow');
    router.stop();
    expect(vi.getTimerCount()).toBe(0);
    open([route('/', { load: never })]).stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('an error that no view shows is logged: where `reportError` is not in a page, it can end the process', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const end = vi.fn();
  vi.stubGlobal('reportError', end);
  const { code } = await answer([route('/', { load: boom })]);
  vi.unstubAllGlobals();
  expect([code, log.mock.calls.length, end.mock.calls.length]).toEqual([500, 1, 0]);
});
