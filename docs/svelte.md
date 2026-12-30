# Svelte

Everything the router does, drawn by Svelte: `Router`, `Route`, `RouterView`, `Outlet`, `Link` and `useRouter`. The import brings the rest too, such as `createRouter` and `redirect`.

```sh
npm install @brishstack/router
```

## A whole app

```svelte App.svelte from=frameworks/svelte/App.svelte check=no
<script lang="ts">
import { Route, Router } from '@brishstack/router/svelte';
import { getTea } from '../tea.js';
import Failed from './Failed.svelte';
import Home from './Home.svelte';
import Shell from './Shell.svelte';
import TeaPage from './TeaPage.svelte';
</script>

<Router error={Failed} notFound={{ view: 'There is no such page' }}>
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
```

```svelte Shell.svelte from=frameworks/svelte/Shell.svelte check=no
<script lang="ts">
import { Link, Outlet, useRouter } from '@brishstack/router/svelte';

const router = useRouter();
</script>

<nav>
  <Link to="/">Home</Link>
  <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
</nav>
<main aria-busy={router.state.status === 'loading'}>
  <Outlet />
</main>
```

```svelte TeaPage.svelte from=frameworks/svelte/TeaPage.svelte check=no
<script lang="ts">
import type { ViewProps } from '@brishstack/router/svelte';
import type { Tea } from '../tea.js';

const { data }: ViewProps<'/teas/:id', Tea> = $props();
</script>

<h1>{data.name}</h1>
<p>From {data.origin}</p>
```

```svelte Failed.svelte from=frameworks/svelte/Failed.svelte check=no
<script lang="ts">
import type { ErrorProps } from '@brishstack/router/svelte';

const { retry }: ErrorProps = $props();
</script>

<h1>That did not work</h1>
<button type="button" onclick={retry}>Try again</button>
```

`Home.svelte` holds an `<h1>`, and `getTea` in `tea.ts` asks your server with `fetch`. Start it as every Svelte app:

```ts main.ts check=no
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
```

This app is a file of our tests, which run it in Chromium, Firefox and WebKit.

- `Shell` holds the menu. The page that is open stands where its `Outlet` is.
- `load` gets the data before the page shows. When it fails, the `error` view shows, and `retry` tries again.
- Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router afterMove={false}>` turns them off.

`<Route>` takes the [options of a route](routes.md#options-of-a-route), and `<Router>` those of `createRouter`, such as `base`.

## Checked links, and a router outside the pages

Write the routes as objects, and TypeScript knows every path. Your other code can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/svelte';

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

declare module '@brishstack/router/svelte' {
  interface Register {
    router: typeof router;
  }
}
```

Then draw `<RouterView router={router} />` in place of `<Router>`. Now a wrong path in a `Link` is a mistake. [Tags or objects?](components.md#tags-or-objects)

## On a server

Use objects, and make [a new router for each request](server.md). Wait for `ready()`, then draw:

```ts check=no
import { memory, pageData, RouterView } from '@brishstack/router/svelte';
import { render } from 'svelte/server';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const { body } = await render(RouterView, { props: { router } });
const data = pageData(router);
```

In the browser, start from the data that came with the page:

```ts check=no
import { RouterView } from '@brishstack/router/svelte';
import { hydrate } from 'svelte';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(RouterView, { target: document.getElementById('app')!, props: { router } });
```

## What to know

- **A view is a component**, and gets `data`, `params` and `search` with `$props()`. A snippet cannot be a view.
- **`useRouter()`** gives the router. Its `state` is live in the page, in `$derived` and in `$effect`. Call it at the top of the script.
- **Put only `<Route>` inside `<Router>`.** Svelte would draw anything else beside the page, and the router cannot stop it.
- Handlers have Svelte's names: `<Link to="/" onclick={…}>`.
- **Unsaved work:** `onDestroy(router.block(() => text !== ''))`. [Unsaved work](moving.md#unsaved-work)
- It needs Svelte 5. For an app made with SvelteKit, use the router that Kit has.
