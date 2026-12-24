import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { type AnyRoute, createRouter, memory, route } from '../src/core/index.js';

const open = <const R extends readonly AnyRoute[]>(routes: R, address = '/', base?: string) =>
  createRouter({ routes, base, history: memory(address) });
/** The views that show, outermost first, and the params. */
const at = (routes: readonly AnyRoute[], address: string) => {
  const { state } = open(routes, address);
  return state.found ? [state.matches.map((m) => m.view).join('>'), { ...state.params }] : 'not found';
};

describe('matching', () => {
  const routes = [
    route('/*rest', { view: 'any' }),
    route('/:page', { view: 'page' }),
    route('/', { view: 'home' }),
    route('/orders', {
      view: 'orders',
      children: [
        route('/:id', { view: 'order', children: [route('/edit', { view: 'edit' })] }),
        route('/new', { view: 'new' }),
      ],
    }),
    route('/files/*path', { view: 'files' }),
    route('/:lang?/about', { view: 'about' }),
  ];
  it.each([
    ['/', ['home', {}]],
    ['/help', ['page', { page: 'help' }]],
    ['/orders', ['orders', {}]],
    ['/orders/', ['orders', {}]],
    ['/orders/42', ['orders>order', { id: '42' }]],
    ['/orders/42/edit', ['orders>order>edit', { id: '42' }]],
    ['/orders/new', ['orders>new', {}]],
    ['/orders/new/edit', ['orders>order>edit', { id: 'new' }]],
    ['/orders/42/nope', ['any', { rest: 'orders/42/nope' }]],
    ['/files', ['files', { path: '' }]],
    ['/files/a/b%20c.txt', ['files', { path: 'a/b c.txt' }]],
    ['/about', ['about', {}]],
    ['/bn/about', ['about', { lang: 'bn' }]],
    ['/orders/%E0%A6%95', ['orders>order', { id: 'ক' }]],
    ['/orders/a%2Fb', ['orders>order', { id: 'a/b' }]],
  ])('%s', (address, expected) => expect(at(routes, address)).toEqual(expected));

  it('does not depend on the order the routes are written in', () => {
    for (const address of ['/', '/help', '/orders/new', '/files/a', '/bn/about', '/x/y'])
      expect(at([...routes].reverse(), address)).toEqual(at(routes, address));
  });
  it('matches fixed text in any script', () => {
    expect(at([route('/চা', { view: 'tea' })], '/%E0%A6%9A%E0%A6%BE')).toEqual(['tea', {}]);
  });
  it('shows an inner / where its parent is, and a / with children only holds them together', () => {
    const shell = [
      route('/', { view: 'home' }),
      route('/', { view: 'shell', children: [route('/a', { view: 'a', children: [route('/', { view: 'index' })] })] }),
    ];
    expect(at(shell, '/')).toEqual(['home', {}]);
    expect(at(shell, '/a')).toEqual(['shell>a>index', {}]);
    expect(at(shell.slice(1), '/')).toBe('not found');
  });
  it.each(['/a//b', '//a', '/a/%E0%A4%A', '/A'])('%s is not found, and does not crash', (address) => {
    expect(at([route('/a', {}), route('/a/:x', {}), route('/a/:x/b', {})], address)).toBe('not found');
  });
  it.each([
    [[route('/a/:id'), route('/a/:slug')], /cannot be told apart/],
    [[route('/a'), route('/a/:id?')], /cannot be told apart/],
    [[route('/a/*rest/b')], /last/],
    [[route('/:id', { children: [route('/:id')] })], /twice/],
    [[route('/a/:')], /name/],
    [[route('a' as '/a')], /start with/],
    [[route('/a//b')], /empty/],
  ])('refuses routes that make no sense (%#)', (bad, message) => {
    expect(() => open(bad as readonly AnyRoute[])).toThrow(message);
  });
  it('shows the notFound view', () => {
    const router = createRouter({ routes: [route('/')], notFound: { view: 'missing' }, history: memory('/x') });
    expect(router.state.found).toBe(false);
    expect(router.state.matches.map((m) => m.view)).toEqual(['missing']);
  });
});

describe('query values', () => {
  const routes = [
    route('/list', {
      search: (q) => ({ page: Number(q.get('page') ?? 1), tag: q.getAll('tag') }),
      children: [route('/:id', { search: (q) => ({ tab: q.get('tab') ?? 'info' }) })],
    }),
  ] as const;
  it('gives each route its own and its parents’, as values', () => {
    const { state } = open(routes, '/list/4?page=3&tag=a&tag=b');
    expect(state.matches.map((m) => m.search)).toEqual([
      { page: 3, tag: ['a', 'b'] },
      { page: 3, tag: ['a', 'b'], tab: 'info' },
    ]);
    expect(state.search).toEqual({ page: 3, tag: ['a', 'b'], tab: 'info' });
  });
  it('writes them, without those that are not there', () => {
    const router = open(routes);
    expect(router.href('/list', { search: { page: 2, tag: ['a b', '&'] } })).toBe('/list?page=2&tag=a+b&tag=%26');
    expect(router.href('/list', { search: { page: undefined }, hash: 'টপ' })).toBe('/list#%E0%A6%9F%E0%A6%AA');
    expect(() => router.href('/list', { search: { page: {} as never } })).toThrow('page');
  });
});

describe('addresses', () => {
  const routes = [route('/'), route('/o/:id'), route('/f/*path'), route('/:lang?/about')] as const;
  it('fills in the params', () => {
    const router = open(routes);
    expect(router.href('/o/:id', { params: { id: 'a/b?#ক' } })).toBe('/o/a%2Fb%3F%23%E0%A6%95');
    expect(router.href('/f/*path', { params: { path: 'a/b c' } })).toBe('/f/a/b%20c');
    expect(router.href('/f/*path', { params: { path: '' } })).toBe('/f');
    expect(router.href('/:lang?/about')).toBe('/about');
    expect(router.href('/:lang?/about', { params: { lang: 'bn' } })).toBe('/bn/about');
  });
  it('what goes in comes out', () => {
    const router = open(routes);
    for (const id of ['42', 'a b', '%', '%2F', 'x/y', '?#&=', 'ক্ষ', '...', '\'"<>', '\\']) {
      router.go('/o/:id', { params: { id } });
      expect(router.state.params).toEqual({ id });
    }
  });
  it('refuses params that would lead somewhere else', () => {
    const router = open(routes);
    for (const id of ['', '.', '..']) expect(() => router.href('/o/:id', { params: { id } }), id).toThrow('id');
    for (const path of ['../x', 'a/../../x', 'a//b', './a'])
      expect(() => router.href('/f/*path', { params: { path } }), path).toThrow('path');
    expect(() => router.href('/o/:id', { params: {} as never })).toThrow('id');
    expect(() => router.href('/nope' as '/')).toThrow('/nope');
  });
  it('visit() takes an address from outside, only when it is one of this app', () => {
    const router = open(routes);
    router.visit('/o/5?x=1#y');
    expect(router.state.location).toMatchObject({ pathname: '/o/5', search: '?x=1', hash: '#y' });
    for (const bad of [
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      '\\\\evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      ' /o/5',
      'o/5',
      '',
    ])
      expect(() => router.visit(bad), JSON.stringify(bad)).toThrow('not an address in this app');
    expect(router.state.location.pathname).toBe('/o/5');
  });
  it('never crashes on an address, and stays the same when read again', () => {
    // A small fixed generator, so that a failure can be repeated.
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const bits = [
      '/',
      '/',
      'o',
      'f',
      'about',
      '%',
      '%2F',
      '%E0',
      '..',
      '.',
      '?',
      '#',
      '&',
      '=',
      'ক',
      ' ',
      '\\',
      ':',
      '*',
      '\0',
    ];
    for (let i = 0; i < 3000; i++) {
      const address = `/${Array.from({ length: next(9) }, () => bits[next(bits.length)]).join('')}`;
      const { state } = open(routes, address);
      const again = open(routes, state.location.href).state;
      expect([again.location, again.params], address).toEqual([state.location, state.params]);
    }
  });
});

describe('moving', () => {
  const routes = [route('/', { view: 'home' }), route('/a', { view: 'a' }), route('/b', { view: 'b' })] as const;
  it('goes, replaces and comes back, and says so once each time', () => {
    const router = open(routes);
    const seen: string[] = [];
    const stop = router.subscribe((state) => seen.push(state.location.pathname));
    router.go('/a');
    router.go('/b', { replace: true });
    router.back();
    expect(seen).toEqual(['/a', '/b', '/']);
    stop();
    router.go('/a');
    expect(seen.length).toBe(3);
  });
  it('replaces when it is there already, so that Back always does something', () => {
    const router = open(routes);
    router.go('/a');
    router.go('/a');
    router.back();
    expect(router.state.location.pathname).toBe('/');
  });
  it('a listener that moves on or stops another does not upset the rest', () => {
    const router = open(routes);
    const last = vi.fn();
    router.subscribe((state) => state.location.pathname === '/a' && router.go('/b'));
    router.subscribe((state) => last(state.location.pathname));
    router.go('/a');
    expect(last.mock.calls).toEqual([['/b']]);
  });
  it('a listener that throws does not keep the others waiting, and is reported', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    vi.stubGlobal('document', {});
    const router = open(routes);
    const heard = vi.fn();
    router.subscribe(() => {
      throw new Error('cannot draw');
    });
    router.subscribe(heard);
    router.go('/a');
    vi.unstubAllGlobals();
    expect([heard.mock.calls.length, String(report.mock.calls[0])]).toEqual([1, 'Error: cannot draw']);
  });
  it('gives a new state each time, and never changes an old one', () => {
    const router = open(routes);
    const before = router.state;
    router.go('/a');
    expect(router.state).not.toBe(before);
    expect(before.location.pathname).toBe('/');
  });
});

describe('base', () => {
  const routes = [route('/'), route('/a/:id')] as const;
  it('is in the address, and not in the routes', () => {
    const router = open(routes, '/app/a/5?x=1', '/app/');
    expect(router.state.location).toMatchObject({ pathname: '/a/5', href: '/app/a/5?x=1' });
    expect(router.href('/')).toBe('/app');
    router.go('/a/:id', { params: { id: 6 } });
    expect(router.state.location.href).toBe('/app/a/6');
    router.visit('/app/a/7');
    expect(router.state.params).toEqual({ id: '7' });
    expect(() => router.visit('/a/7')).toThrow('not an address in this app');
  });
  it('/application is not inside /app', () => {
    expect(open(routes, '/application', '/app').state.found).toBe(false);
    expect(open(routes, '/app', '/app').state.found).toBe(true);
  });
});

it('memory() refuses a whole URL', () => {
  expect(() => memory('https://x.example/a')).toThrow('starts with');
});

it('the core uses nothing from outside its own folder', () => {
  const folder = new URL('../src/core/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const text = readFileSync(new URL(file, folder), 'utf8');
    for (const [, from] of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)/g))
      expect(from, file).toMatch(/^\.\/[\w-]+\.js$/);
  }
});
