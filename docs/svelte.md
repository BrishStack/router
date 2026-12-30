# Svelte

Pages, links and data for a Svelte app. You write the pages as Svelte components, and the routes as tags.

## 1. Install

In your Svelte app:

```sh tab=npm
npm install @brishstack/router
```

```sh tab=pnpm
pnpm add @brishstack/router
```

```sh tab=yarn
yarn add @brishstack/router
```

```sh tab=bun
bun add @brishstack/router
```

It needs Svelte 5, and brings nothing else along. Is it a SvelteKit app? Then use the router that Kit has.

## 2. Make two pages

This is a whole app, of four small files. Copy them, and press the links:

```svelte tab=App.svelte src/App.svelte from=frameworks/svelte/first/App.svelte check=no
<script lang="ts">
import { Route, Router } from '@brishstack/router/svelte';
import Home from './Home.svelte';
import Layout from './Layout.svelte';
import TeaPage from './TeaPage.svelte';
</script>

<Router>
  <Route path="/" view={Layout}>
    <Route path="/" view={Home} title="Home" />
    <Route path="/teas/:id" view={TeaPage} title="A tea" />
  </Route>
</Router>
```

```svelte tab=Layout.svelte src/Layout.svelte from=frameworks/svelte/first/Layout.svelte check=no
<script lang="ts">
import { Link, Outlet } from '@brishstack/router/svelte';
</script>

<nav>
  <Link to="/">Home</Link>
  <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
</nav>
<Outlet />
```

```svelte tab=Home.svelte src/Home.svelte from=frameworks/svelte/first/Home.svelte check=no
<h1>Tea, sorted</h1>
```

```svelte tab=TeaPage.svelte src/TeaPage.svelte from=frameworks/svelte/first/TeaPage.svelte check=no
<script lang="ts">
import type { ViewProps } from '@brishstack/router/svelte';

const { params }: ViewProps<'/teas/:id'> = $props();
</script>

<h1>A cup of {params.id}</h1>
```

The address changes, Back works, and the page is not loaded again.

| Tag | Does |
| --- | --- |
| `<Router>` | holds the routes, and draws the page that is open |
| `<Route>` | says which address shows which component. A route inside another one shows inside its page |
| `<Outlet>` | the place for the page inside, here in `Layout` |
| `<Link>` | goes to a page. `:id` in the path is a part that changes, and `params` fills it in |

## 3. Load data before a page shows

Give the route a `load`. The page opens when the data is there. When loading fails, the `error` page shows:

```svelte tab=App.svelte src/App.svelte from=frameworks/svelte/App.svelte mark=1,6-7 check=no
<Router error={Failed} notFound={{ view: 'There is no such page' }}>
  <Route path="/" view={Layout}>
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

```svelte tab=TeaPage.svelte src/TeaPage.svelte from=frameworks/svelte/TeaPage.svelte check=no
<script lang="ts">
import type { ViewProps } from '@brishstack/router/svelte';
import type { Tea } from './tea.js';

const { data }: ViewProps<'/teas/:id', Tea> = $props();
</script>

<h1>{data.name}</h1>
<p>From {data.origin}</p>
```

```svelte tab=Failed.svelte src/Failed.svelte from=frameworks/svelte/Failed.svelte check=no
<script lang="ts">
import type { ErrorProps } from '@brishstack/router/svelte';

const { retry }: ErrorProps = $props();
</script>

<h1>That did not work</h1>
<button type="button" onclick={retry}>Try again</button>
```

```ts tab=tea.ts src/tea.ts from=frameworks/tea.ts check=no
export type Tea = { name: string; origin: string };

export async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}
```

In `App.svelte`, import `Failed` and `getTea` too. `getTea` stands for your own `fetch`. Without a server for it you see the `Failed` page, and that is right.

- What `load` gives is the `data` of the page.
- `retry` loads again.
- `notFound` shows for an address that no route has.

[More about loading](loading.md)

## How do I …

At the top of the script, `const router = useRouter()`. Its `state` is live in the page, in `$derived` and in `$effect`. Then:

| I want to | Write |
| --- | --- |
| open a page from my code | `router.go('/teas/:id', { params: { id: 'assam' } })` |
| go back | `router.back()` |
| show which link is open | CSS: `nav a[aria-current] { font-weight: bold }` |
| show that a page is loading | `router.state.status === 'loading'` |
| read `?sort=price` | `<Route search={(query) => ({ sort: query.get('sort') })} … />`. The page then gets `search.sort` |
| load the code of a page later | `const reports = async () => ({ view: (await import('./Reports.svelte')).default })`, and `<Route path="/reports" lazy={reports} />` |
| ask before unsaved work is lost | `onDestroy(router.block(() => changed))`. [Unsaved work](moving.md#unsaved-work) |
| open a page only after sign-in | [`before`](sign-in.md) |
| draw pages on a server | [On a server](server.md#with-another-framework) |

Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router afterMove={false}>` turns them off.

## Find wrong links while you type

Write the same routes as objects, in a file of their own. TypeScript then knows every path, and code outside the pages can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/svelte';

export const router = createRouter({
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: Home, title: 'Home' }),
        route('/teas/:id', { view: TeaPage, title: 'A tea' }),
      ],
    }),
  ],
});

// Tells `Link` and `useRouter` about these routes.
declare module '@brishstack/router/svelte' {
  interface Register {
    router: typeof router;
  }
}
```

Draw `<RouterView router={router} />` in place of `<Router>`. The pages stay as they are. [Tags or objects?](components.md#tags-or-objects)

## Good to know

- Put only `<Route>` inside `<Router>`. Svelte would draw anything else beside the page, and the router cannot stop it.
- A page is a component. A snippet cannot be one.
- Handlers have Svelte's names: `<Link to="/" onclick={…}>`.
