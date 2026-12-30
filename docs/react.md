# React

Everything the router does, drawn by React: `Router`, `Route`, `RouterView`, `Outlet`, `Link` and `useRouter`. The import brings the rest too, such as `createRouter` and `redirect`.

```sh
npm install @brishstack/router
```

## A whole app

```tsx App.tsx from=frameworks/react.tsx check=no
import { type ErrorProps, Link, Outlet, Route, Router, useRouter, type ViewProps } from '@brishstack/router/react';

type Tea = { name: string; origin: string };

const Shell = () => (
  <>
    <nav>
      <Link to="/">Home</Link>{' '}
      <Link to="/teas/:id" params={{ id: 'assam' }}>
        Assam
      </Link>
    </nav>
    <main aria-busy={useRouter().state.status === 'loading'}>
      <Outlet />
    </main>
  </>
);
const Home = () => <h1>Tea, sorted</h1>;
const TeaPage = ({ data }: ViewProps<'/teas/:id', Tea>) => (
  <>
    <h1>{data.name}</h1>
    <p>From {data.origin}</p>
  </>
);
const Failed = ({ retry }: ErrorProps) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={retry}>
      Try again
    </button>
  </>
);

async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}

export const App = () => (
  <Router error={Failed} notFound={{ view: () => <h1>There is no such page</h1> }}>
    <Route path="/" view={Shell}>
      <Route path="/" view={Home} title="Home" />
      <Route
        path="/teas/:id"
        load={({ params, signal }) => getTea(params.id, signal)}
        title={(tea) => tea.name}
        view={TeaPage}
      />
    </Route>
  </Router>
);
```

```tsx main.tsx check=no
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('app')!).render(<App />);
```

This app is a file of our tests, which run it in Chromium, Firefox and WebKit.

- `Shell` holds the menu. The page that is open stands where its `Outlet` is.
- `load` gets the data before the page shows. When it fails, the `error` view shows, and `retry` tries again.
- Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router afterMove={false}>` turns them off.

`<Route>` takes the [options of a route](routes.md#options-of-a-route), and `<Router>` those of `createRouter`, such as `base`.

## Checked links, and a router outside the pages

Write the routes as objects, and TypeScript knows every path. Your other code can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/react';

export const router = createRouter({
  routes: [
    route('/', {
      view: Shell,
      children: [
        route('/', { view: Home, title: 'Home' }),
        route('/teas/:id', { load: ({ params, signal }) => getTea(params.id, signal), view: TeaPage }),
      ],
    }),
  ],
  error: Failed,
});

declare module '@brishstack/router/react' {
  interface Register {
    router: typeof router;
  }
}
```

Then draw `<RouterView router={router} />` in place of `<Router>`. Now a wrong path in a `Link` is a mistake. [Tags or objects?](components.md#tags-or-objects)

## On a server

Use objects, and make [a new router for each request](server.md). Wait for `ready()`, then draw:

```tsx check=no
import { memory, pageData, RouterView } from '@brishstack/router/react';
import { renderToString } from 'react-dom/server';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = renderToString(<RouterView router={router} />);
const data = pageData(router);
```

In the browser, start from the data that came with the page:

```tsx check=no
import { RouterView } from '@brishstack/router/react';
import { hydrateRoot } from 'react-dom/client';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrateRoot(document.getElementById('app')!, <RouterView router={router} />);
```

## What to know

- **Write a component in place of an element:** `view={Home}`, not `view={<Home />}`. Both work, but only a component gets `data`, `params` and `search`.
- **Inside `<Router>` only `<Route>` and `<>` can stand.** React cannot look into a component of yours before it draws it.
- **`useRouter()`** gives the router, with the `state` that is being drawn. The component is drawn again when it changes. There are no other hooks.
- **Unsaved work:** call `router.block()` in an effect and return what it gives. [Unsaved work](moving.md#unsaved-work)
- **`Suspense`:** the focus moves as soon as React has drawn. Let `load` or `lazy` of the route wait, and not a `Suspense` around the page.
- It needs React 19. Our tests also run it in strict mode.
