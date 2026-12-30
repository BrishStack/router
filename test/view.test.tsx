import { effect, onCleanup, type Renderable, Show, signal } from '@brishstack/js';
import { ErrorBoundary } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { afterEach, expect, test, vi } from 'vitest';
import {
  type AnyRoute,
  createRouter,
  type ErrorProps,
  memory,
  Outlet,
  type RouterOptions,
  RouterView,
  route,
  useRouter,
  type ViewProps,
} from '../src/libraries/brishstack/index.js';

let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
});
/** A promise that the test settles itself. */
function later() {
  let done!: (value: string) => void;
  let fail!: (error: unknown) => void;
  const promise = new Promise<string>((a, b) => ([done, fail] = [a, b]));
  return { promise, done, fail };
}
const settle = () => new Promise((done) => setTimeout(done));
const open = <const R extends readonly AnyRoute[]>(
  routes: R,
  address = '/',
  more: Partial<Omit<RouterOptions<readonly AnyRoute[]>, 'routes'>> = {},
) => {
  const router = createRouter({ routes, history: memory(address), ...more });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} afterMove={false} />, host);
  stop = () => {
    dispose();
    router.stop();
  };
  return { router, host, dispose };
};
/** A view that counts how often it is made. */
const counted = (draw: (props: ViewProps & ErrorProps) => Renderable) => {
  const seen = { made: 0 };
  const view = (props: ViewProps & ErrorProps) => {
    seen.made++;
    return draw(props);
  };
  return { seen, view };
};

test('draws the matches one inside the other, and a view that is no function as it is', async () => {
  const shell = () => (
    <main>
      <Outlet />
    </main>
  );
  const { router, host } = open(
    [
      route('/', { view: shell, children: [route('/', { view: 'Home' }), route('/a', { view: () => <p>A</p> })] }),
      route('/b', { view: <b>B</b> }),
    ],
    '/',
    { notFound: { view: () => <i>Nothing here</i> } },
  );
  expect(host.innerHTML).toBe('<main>Home</main>');
  router.go('/a');
  expect(host.innerHTML).toBe('<main><p>A</p></main>');
  router.go('/b');
  expect(host.innerHTML).toBe('<b>B</b>');
  router.visit('/nope');
  expect(host.innerHTML).toBe('<i>Nothing here</i>');
});

test('a view stays while its route does, and its props follow', async () => {
  const shop = counted((props) => (
    <section>
      <h1>{(props.data as { name: string }).name}</h1>
      <Outlet />
    </section>
  ));
  const order = counted((props) => (
    <p>
      {props.params.id} {String((props.search as { page: number }).page)} {String(props.data)}
    </p>
  ));
  const { router, host } = open(
    [
      route('/:shop', {
        view: shop.view,
        load: ({ params }) => ({ name: params.shop.toUpperCase() }),
        children: [
          route('/', { view: 'All' }),
          route('/:id', {
            view: order.view,
            search: (q) => ({ page: Number(q.get('page') ?? 1) }),
            load: ({ params }) => `order ${params.id}`,
          }),
        ],
      }),
    ],
    '/tea/1',
  );
  await router.ready();
  const [section, p] = [host.querySelector('section'), host.querySelector('p')];
  expect(p?.textContent).toBe('1 1 order 1');
  router.go('/:shop/:id', { params: { shop: 'tea', id: 2 }, search: { page: 3 } });
  await router.ready();
  expect(p?.textContent).toBe('2 3 order 2');
  router.go('/:shop/:id', { params: { shop: 'jam', id: 2 } });
  await router.ready();
  expect(host.querySelector('h1')?.textContent).toBe('JAM');
  expect([host.querySelector('section'), host.querySelector('p')]).toEqual([section, p]);
  router.go('/:shop', { params: { shop: 'jam' } });
  await router.ready();
  expect(section?.textContent).toBe('JAMAll');
  router.reload();
  await router.ready();
  expect([host.querySelector('section') === section, shop.seen.made, order.seen.made]).toEqual([true, 1, 1]);
});

test('a parent does not hear of a move that changes nothing for it', () => {
  const heard: unknown[] = [];
  const shell = (props: ViewProps) => {
    effect(() => void heard.push([props.params, props.search, props.data]));
    return <Outlet />;
  };
  const { router } = open(
    [route('/:shop', { view: shell, children: [route('/a', { view: 'a' }), route('/b', { view: 'b' })] })],
    '/tea/a',
  );
  router.visit('/tea/b');
  router.visit('/tea/a?x=1');
  expect(heard.length).toBe(1);
  router.visit('/jam/a');
  expect(heard.length).toBe(2);
});

test('a view on its way out never sees the values of the next one', async () => {
  const names: string[] = [];
  const One = (props: ViewProps<'/one', { name: string }, { page: number }>) => {
    effect(() => void names.push(props.data.name));
    // Such as saving a draft on the way out.
    onCleanup(() => void names.push(`${props.data.name} closed, page ${props.search.page}`));
    return <p>{props.data.name}</p>;
  };
  const { router, host } = open([
    route('/', { view: One, search: () => ({ page: 1 }), load: () => ({ name: 'one' }) }),
    route('/two', { view: 'two' }),
  ]);
  await router.ready();
  router.go('/two');
  expect([names, host.textContent]).toEqual([['one', 'one closed, page 1'], 'two']);
});

test('pending and error views take the place of the route, and retry loads again', async () => {
  let answer = later();
  const { router, host } = open(
    [
      route('/', {
        view: () => (
          <main>
            <Outlet />
          </main>
        ),
        children: [
          route('/', {
            view: (props: ViewProps) => <p>{String(props.data)}</p>,
            load: () => answer.promise,
            pending: () => <i>Wait</i>,
            error: (props: ErrorProps) => (
              <button type="button" onClick={props.retry}>
                {(props.error as Error).message}
              </button>
            ),
          }),
        ],
      }),
    ],
    '/',
  );
  await vi.waitFor(() => expect(host.innerHTML).toBe('<main><i>Wait</i></main>'));
  answer.fail(new Error('no tea'));
  await router.ready();
  const button = host.querySelector('button');
  expect(button?.textContent).toBe('no tea');
  answer = later();
  answer.done('tea');
  button?.click();
  await router.ready();
  expect(host.innerHTML).toBe('<main><p>tea</p></main>');
});

test('an error while a view draws shows the error view of that route, and new data tries again', async () => {
  let name: string | undefined;
  const Failed = (props: ErrorProps) => (
    <button type="button" onClick={props.retry}>
      {String(props.error instanceof TypeError)}
    </button>
  );
  const Order = (props: ViewProps<'/:id', { name: string }>) => <p>{props.data.name.toUpperCase()}</p>;
  const { router, host } = open(
    [
      route('/', {
        view: () => (
          <main>
            <Outlet />
          </main>
        ),
        error: Failed,
        children: [
          route('/:id', { view: Order, load: ({ params }) => ({ name: params.id === '1' ? name : params.id }) }),
        ],
      }),
    ],
    '/1',
  );
  await router.ready();
  expect(host.innerHTML).toBe('<main><button type="button">true</button></main>');
  // Another page of the same route.
  router.visit('/two');
  await router.ready();
  expect(host.innerHTML).toBe('<main><p>TWO</p></main>');
  // It was there, and fails on an update.
  router.visit('/1');
  await router.ready();
  expect(host.querySelector('main > button')).not.toBeNull();
  name = 'tea';
  host.querySelector('button')?.click();
  await router.ready();
  expect(host.innerHTML).toBe('<main><p>TEA</p></main>');
});

test('an error without an error view goes on up, and one in an error view too', () => {
  const broken = () => {
    throw new Error('broken');
  };
  expect(() => open([route('/', { view: broken })])).toThrow('broken');
  stop = () => {};
  const { host } = open([
    route('/', {
      view: () => <Outlet />,
      error: (props: ErrorProps) => <p>{(props.error as Error).message}</p>,
      children: [
        route('/', {
          view: () => {
            throw new Error('first');
          },
          error: () => {
            throw new Error('second');
          },
        }),
      ],
    }),
  ]);
  expect(host.innerHTML).toBe('<p>second</p>');
});

test('a page that cannot be drawn after a move goes to a boundary around it, or is reported', async () => {
  const routes = [
    route('/', { view: 'home' }),
    route('/broken', {
      load: async () => 1,
      view: () => {
        throw new Error('broken');
      },
    }),
  ] as const;
  const router = createRouter({ routes, history: memory() });
  const host = document.body.appendChild(document.createElement('div'));
  stop = render(
    () => (
      <ErrorBoundary fallback={(error: unknown) => <i>{(error as Error).message}</i>}>
        <RouterView router={router} />
      </ErrorBoundary>
    ),
    host,
  );
  router.go('/broken');
  await router.ready();
  expect(host.innerHTML).toBe('<i>broken</i>');
  stop();

  const report = vi.fn();
  vi.stubGlobal('reportError', report);
  const alone = open(routes);
  alone.router.go('/broken');
  // It does not wait for ever.
  expect((await alone.router.ready()).location.pathname).toBe('/broken');
  expect(String(report.mock.calls[0])).toBe('Error: broken');
  vi.unstubAllGlobals();
});

test('useRouter: moving, and a state that is live', async () => {
  const Shell = () => {
    const router = useRouter();
    return (
      <button type="button" onClick={() => router.go('/a/:id', { params: { id: 1 } })}>
        {router.state.location.pathname}
      </button>
    );
  };
  const { host } = open([route('/', { view: Shell, children: [route('/', {}), route('/a/:id')] })]);
  const button = host.querySelector('button');
  expect(button?.textContent).toBe('/');
  button?.click();
  expect(button?.textContent).toBe('/a/1');
});

test('a view that moves on while it is drawn', async () => {
  const Old = () => {
    useRouter().go('/new', { replace: true });
    return 'old';
  };
  const { host } = open([route('/', { view: Old }), route('/new', { view: 'new' })]);
  await settle();
  expect(host.textContent).toBe('new');
});

test('when it goes away it stops listening, and leaves the router alone', async () => {
  const [there, setThere] = signal(true);
  const gone = vi.fn();
  const router = createRouter({ routes: [route('/', { view: () => 'home' }), route('/a')], history: memory() });
  const listeners = vi.spyOn(router, 'subscribe');
  const host = document.body.appendChild(document.createElement('div'));
  stop = render(
    () => (
      <Show when={there()}>
        <RouterView router={router} />
      </Show>
    ),
    host,
  );
  expect([host.textContent, listeners.mock.calls.length]).toEqual(['home', 2]);
  expect(document.querySelector('[role=status]')).not.toBeNull();
  setThere(false);
  expect([host.textContent, document.querySelector('[role=status]')]).toEqual(['', null]);
  router.subscribe(gone);
  router.go('/a');
  expect(router.state.location.pathname).toBe('/a');
  expect(gone).toHaveBeenCalledOnce();
});

test('parts outside a RouterView say so', () => {
  const host = document.createElement('div');
  expect(() => render(() => <Outlet />, host)).toThrow('inside <RouterView>');
  expect(() => render(() => useRouter() as never, host)).toThrow('inside <RouterView>');
});

test('another route, status or view is made anew, also when the rest is the same', async () => {
  const made = vi.fn();
  const View = () => {
    made();
    return <Outlet />;
  };
  const answer = later();
  const { router } = open([
    route('/', { view: View }),
    route('/b', { view: View }),
    route('/c', { view: View, pending: View, load: () => answer.promise }),
  ]);
  router.go('/b');
  expect(made).toHaveBeenCalledTimes(2);
  router.go('/c');
  await vi.waitFor(() => expect(router.state.matches[0]?.status).toBe('pending'));
  expect(made).toHaveBeenCalledTimes(3);
  answer.done('tea');
  await router.ready();
  expect(made).toHaveBeenCalledTimes(4);
});

test('an error view that comes later takes the place of the first', async () => {
  const lazy = vi.fn(async () => ({
    load: () => Promise.reject(new Error('down')),
    error: () => 'its own',
  }));
  lazy.mockRejectedValueOnce(new Error('no file'));
  const { router, host } = open([route('/', { lazy })], '/', { error: () => 'of the router' });
  await router.ready();
  expect(host.textContent).toBe('of the router');
  router.reload();
  await router.ready();
  expect(host.textContent).toBe('its own');
});

test('it stops listening to the router', () => {
  const router = createRouter({ routes: [route('/', { view: 'home' })], history: memory() });
  const subscribe = router.subscribe;
  const stopped = vi.fn();
  router.subscribe = (listener) => {
    const stop = subscribe(listener);
    return () => {
      stopped();
      stop();
    };
  };
  const host = document.body.appendChild(document.createElement('div'));
  render(() => <RouterView router={router} afterMove={false} />, host)();
  expect(stopped).toHaveBeenCalledOnce();
});

test('a route without a view shows the ones inside it', () => {
  const { host, router } = open([
    route('/orders', { children: [route('/', {}), route('/:id', { view: (props: ViewProps) => props.params.id })] }),
    route('/', {}),
  ]);
  router.visit('/orders/5');
  expect(host.textContent).toBe('5');
  router.visit('/orders');
  expect(host.textContent).toBe('');
});

test('what someone typed in a parent stays while a child is asked about', async () => {
  const Shell = () => (
    <>
      <input />
      <Outlet />
    </>
  );
  const { router, host } = open(
    [
      route('/', {
        view: Shell,
        pending: () => <i>Wait</i>,
        children: [route('/', {}), route('/a', { before: () => new Promise((done) => setTimeout(done, 60)) })],
      }),
    ],
    '/',
    { pendingAfter: 10 },
  );
  const input = host.querySelector('input')!;
  input.value = 'typed';
  router.go('/a');
  await vi.waitFor(() => expect(host.querySelector('i')).not.toBeNull());
  await router.ready();
  expect(host.querySelector('input')).toBe(input);
});
