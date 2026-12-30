# Solid

Everything the router does, drawn by Solid: `Router`, `Route`, `RouterView`, `Outlet`, `Link` and `useRouter`. The import brings the rest too, such as `createRouter` and `redirect`.

```sh
npm install @brishstack/router
```

## A whole app

```tsx App.tsx from=frameworks/solid.tsx check=no
import { type ErrorProps, Link, Outlet, Route, Router, useRouter, type ViewProps } from '@brishstack/router/solid';

type Tea = { name: string; origin: string };

function Shell() {
  const router = useRouter();
  return (
    <>
      <nav>
        <Link to="/">Home</Link>{' '}
        <Link to="/teas/:id" params={{ id: 'assam' }}>
          Assam
        </Link>
      </nav>
      <main aria-busy={router.state.status === 'loading' ? 'true' : 'false'}>
        <Outlet />
      </main>
    </>
  );
}
const Home = () => <h1>Tea, sorted</h1>;
const TeaPage = (props: ViewProps<'/teas/:id', Tea>) => (
  <>
    <h1>{props.data.name}</h1>
    <p>From {props.data.origin}</p>
  </>
);
const Failed = (props: ErrorProps) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={props.retry}>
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
import { render } from '@solidjs/web';
import { App } from './App';

render(() => <App />, document.getElementById('app')!);
```

This app is a file of our tests, which run it in Chromium, Firefox and WebKit.

- `Shell` holds the menu. The page that is open stands where its `Outlet` is.
- `load` gets the data before the page shows. When it fails, the `error` view shows, and `retry` tries again.
- Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router afterMove={false}>` turns them off.

`<Route>` takes the [options of a route](routes.md#options-of-a-route), and `<Router>` those of `createRouter`, such as `base`.

## Checked links, and a router outside the pages

Write the routes as objects, and TypeScript knows every path. Your other code can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/solid';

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

declare module '@brishstack/router/solid' {
  interface Register {
    router: typeof router;
  }
}
```

Then draw `<RouterView router={router} />` in place of `<Router>`. Now a wrong path in a `Link` is a mistake. [Tags or objects?](components.md#tags-or-objects)

## On a server

Use objects, and make [a new router for each request](server.md). Wait for `ready()`, then draw:

```tsx check=no
import { memory, pageData, RouterView } from '@brishstack/router/solid';
import { renderToString } from '@solidjs/web';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = renderToString(() => <RouterView router={router} />);
const data = pageData(router);
```

Put Solid's `generateHydrationScript()` in the `<head>` too.

In the browser, start from the data that came with the page:

```tsx check=no
import { RouterView } from '@brishstack/router/solid';
import { hydrate } from '@solidjs/web';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(() => <RouterView router={router} />, document.getElementById('app')!);
```

## What to know

- **Do not take `props` apart**, as everywhere in Solid: `props.data.name`. They are live.
- **`useRouter()`** gives the router. Its `state` is live where Solid follows values: in JSX, a memo or an effect.
- **Unsaved work:** `onCleanup(router.block(() => text() !== ''))`. [Unsaved work](moving.md#unsaved-work)
- `load` runs before the page shows. For data that may come later, use Solid's own async memos inside the page.
- It needs Solid 2, with `solid-js` and `@solidjs/web`.
