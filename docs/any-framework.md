# A plain page, or any framework

`@brishstack/router/core` needs no framework and no other package. It keeps what is open in `router.state` and tells you when that changes. You draw it.

| You need | |
| --- | --- |
| `router.state` | what is open. [A new object after each change](moving.md) |
| `router.subscribe(fn)` | runs `fn` after each change, and gives a stop function |
| `state.matches` | what to draw, outermost first. Each has its `view`, exactly as you wrote it in the route, and [`data`, `error` and `status`](loading.md#waiting-and-errors) |
| `router.listen(element)` | makes [ordinary links](moving.md#ordinary-links) open their pages |
| `afterMove(router)` | [focus, title, scroll and screen readers](after-a-move.md) |

All of it in one small example. It makes its elements itself, and no framework helps it:

```ts live height=230
import { createRouter, memory, route } from '@brishstack/router/core';

const router = createRouter({
  history: memory('/teas/assam'), // in your app, leave this out
  routes: [
    route('/', { view: () => 'Welcome' }),
    route('/teas/:id', { view: (id: string) => `A cup of ${id}` }),
  ],
});

export default () => {
  const page = document.createElement('p');
  page.className = 'text-xl font-semibold';

  const draw = () => {
    const match = router.state.matches.at(-1);
    page.textContent = match ? (match.view as (id?: string) => string)(match.params.id) : 'Nothing here';
  };
  router.subscribe(draw);
  draw();

  const buttons = ['/', '/teas/assam', '/teas/sencha', '/nowhere'].map((address) => {
    const button = document.createElement('button');
    button.className = 'btn btn-outline btn-sm font-mono';
    button.textContent = address;
    button.onclick = () => router.visit(address);
    return button;
  });
  const row = document.createElement('div');
  row.className = 'flex flex-wrap gap-2';
  row.append(...buttons);

  const app = document.createElement('div');
  app.className = 'grid gap-4';
  app.append(page, row);
  return app;
};
```

## On a plain page

No build is needed. A browser finds the package with an import map:

```html examples/plain/index.html
    <script type="importmap">
      { "imports": { "@brishstack/router/core": "/node_modules/@brishstack/router/dist/core/index.js" } }
    </script>
    <script type="module" src="/app.js"></script>
```

A view can be a function that gives the elements of a page. `make` is a small function of the sample, around `document.createElement`:

```js examples/plain/app.js check=no
const Walk = ({ data }) => [
  make('h1', {}, data.name),
  make('p', {}, `${data.km} km, about ${Math.round(data.km / 4)} hours.`),
  make('p', {}, data.about),
  make('p', {}, make('a', { href: router.href('/walks') }, 'All walks')),
];
```

```js examples/plain/app.js check=no
const router = createRouter({
  routes: [
    route('/', { view: Home }),
    route('/walks', { view: Walks, load: ({ signal }) => ask('/walks', signal), title: 'All walks' }),
    route('/walks/:id', {
      view: Walk,
      load: ({ params, signal }) => ask(`/walks/${encodeURIComponent(params.id)}`, signal),
      title: (walk) => walk.name,
    }),
    route('/weather', { view: Weather, load: ({ signal }) => ask('/weather', signal), title: 'Weather' }),
  ],
  pending: Loading,
  error: Failed,
  notFound: { view: Missing, title: 'There is no such page' },
});
```

Then draw what shows, now and after each change:

```js examples/plain/app.js check=no
const main = document.querySelector('main');
let shown;
function draw({ matches, location, status }) {
  document.getElementById('bar').hidden = status !== 'loading';
  for (const link of document.querySelectorAll('nav a'))
    if (link.getAttribute('href') === location.pathname) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  // Only `status` changed: a move began, and the old page stays until the new one is there.
  if (matches === shown) return;
  shown = matches;
  const page = matches.at(-1);
  main.replaceChildren(...(page ? page.view(page) : []));
}

// Focus, title, scroll and a word to screen readers. Before `draw`: it notes what has the focus in the old page.
afterMove(router);
router.subscribe(draw);
draw(router.state);
// Every link above is an ordinary one.
router.listen(document);
```

- Put texts into the page as texts, with `append` or `textContent`. With `innerHTML`, a text from your data could become a script.
- A page that is drawn again loses its focus and what was typed in it. So `draw` leaves it alone while only `status` changes.
- This app has one level of routes, so it draws only the last match. With [routes inside routes](routes.md#routes-inside-routes), draw each match inside the one before it.
- The server must send the same page for every address. When it only has files, use [`hash()`](moving.md#kinds-of-address).

`examples/plain` is the whole app, with a list, a page that fails and one that is not there: `npm run build`, then `npm run sample:plain`.

## React

There is no `@brishstack/router/react` yet. This file does its work. Copy it into your app:

```ts test/browser/react/adapter.ts
import {
  Component,
  type ComponentType,
  createContext,
  createElement,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { afterMove, type Match, type Router, type RouterState } from '@brishstack/router/core';

type AnyRouter = Pick<Router<never>, 'state' | 'subscribe' | 'listen' | 'reload'>;
const Place = createContext<{ router: AnyRouter; state: RouterState; at: number } | undefined>(undefined);
function usePlace() {
  const place = useContext(Place);
  if (!place) throw new Error('This must be used inside <RouterView>.');
  return place;
}

/** What is open now, the same for everything that is drawn together. */
export const useRouterState = (): RouterState => usePlace().state;

/** Draws the page that is open. Once, at the root of the app. */
export function RouterView({ router }: { router: AnyRouter }): ReactNode {
  const state = useSyncExternalStore(router.subscribe, () => router.state);
  // After the line above: React draws a moment after it hears the news, and `afterMove` must come after that.
  useEffect(() => afterMove(router), [router]);
  useEffect(() => router.listen(document), [router]);
  return createElement(Place.Provider, { value: { router, state, at: 0 } }, createElement(Outlet));
}

/** Draws the route inside this one, in the view of its parent. */
export function Outlet(): ReactNode {
  const { router, state, at } = usePlace();
  const match = state.matches[at];
  if (!match) return null;
  const draw = (view: unknown, error: unknown) =>
    !view || typeof view === 'string' || isValidElement(view)
      ? (view as ReactNode)
      : createElement(view as ComponentType<Record<string, unknown>>, { ...match, error, retry: router.reload });
  const inside = match.view === undefined ? createElement(Outlet) : draw(match.view, match.error);
  const { errorView } = match;
  return createElement(
    Place.Provider,
    // A view stays while its route does. Only what it gets changes.
    { key: `${match.path} ${match.status}`, value: { router, state, at: at + 1 } },
    errorView === undefined
      ? inside
      : createElement(Catch, { match, instead: (error) => draw(errorView, error) }, inside),
  );
}

/** Shows something else when drawing fails, until there is a new page or new data to try. */
class Catch extends Component<{ match: Match; instead: (error: unknown) => ReactNode; children?: ReactNode }> {
  override state = { failed: false, error: undefined };
  static getDerivedStateFromError = (error: unknown) => ({ failed: true, error });
  override componentDidUpdate(before: { match: Match }) {
    if (this.state.failed && before.match !== this.props.match) this.setState({ failed: false });
  }
  override render() {
    return this.state.failed ? this.props.instead(this.state.error) : this.props.children;
  }
}
```

It is a file of this repository's tests, which run it with React 19 in strict mode. They check that what is drawn together never comes from two versions of the state, also while React draws something else in pieces.

Make the router once, outside the components. The line about `react` is only for a project whose own settings do not say so:

```tsx
// router.tsx
/** @jsxImportSource react */
import { createRouter, route } from '@brishstack/router/core';
import { Outlet, useRouterState } from './adapter.js';

function Shell() {
  const { status, location } = useRouterState();
  const orders = router.href('/orders');
  return (
    <>
      <nav>
        <a href={router.href('/')}>Home</a>{' '}
        <a href={orders} aria-current={location.href === orders ? 'page' : undefined}>Orders</a>
      </nav>
      <main aria-busy={status === 'loading'}>
        <Outlet />
      </main>
    </>
  );
}
const Order = (props: { data: { name: string } }) => <h1>{props.data.name}</h1>;
const Failed = (props: { retry: () => void }) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={props.retry}>Try again</button>
  </>
);

export const router = createRouter({
  routes: [
    route('/', {
      view: Shell,
      error: Failed,
      children: [
        route('/', { view: <h1>Home</h1> }),
        route('/orders', { view: <h1>Orders</h1> }),
        route('/orders/:id', {
          view: Order,
          load: async ({ params, signal }) => (await fetch(`/api/orders/${encodeURIComponent(params.id)}`, { signal })).json(),
        }),
      ],
    }),
  ],
});
```

```tsx
/** @jsxImportSource react */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterView } from './adapter.js';
import { router } from './router.js';

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <RouterView router={router} />
  </StrictMode>,
);
```

- A view gets the whole match as its props, such as `data`, `params` and `search`, with `retry` for an `error` view.
- Links are ordinary ones. `router.href('/orders/:id', { params: { id: 42 } })` checks the path and the params.
- In components, read the state with `useRouterState()`, not from `router.state`: React would not hear of a change, and could draw two versions side by side.
- [Unsaved work](moving.md#unsaved-work): call `router.block()` in an effect and return its stop function.
- `afterMove` runs as soon as React has drawn. A view that waits in a `Suspense` of yours comes later, and does not get the focus. Let `load` or `lazy` of the route wait instead.
- It is for the browser: pages from a server have not been tried with it.

## Another framework

The same three steps work everywhere:

1. Keep `router.state` where the framework sees that it changed, and set it anew in `router.subscribe`. Give the whole page the same one.
2. Draw `matches[0]`, and let its view draw the next one inside it. Keep a view while its route and `status` stay the same.
3. Call `router.listen(document)` and `afterMove(router)`. When the framework draws at once in `subscribe`, call `afterMove` before it. When it draws a moment later, call `afterMove` after it.
