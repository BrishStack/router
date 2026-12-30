# Vue

Pages, links and data for a Vue app. You write the pages as Vue components, and the routes as tags.

## 1. Install

In your Vue app:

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

It needs Vue 3.5, and brings nothing else along.

## 2. Make two pages

This is a whole app, of four small files. Copy them, and press the links:

```vue tab=App.vue src/App.vue from=frameworks/vue/first/App.vue check=no
<script setup lang="ts">
import { Route, Router } from '@brishstack/router/vue';
import Home from './Home.vue';
import Layout from './Layout.vue';
import TeaPage from './TeaPage.vue';
</script>

<template>
  <Router>
    <Route path="/" :view="Layout">
      <Route path="/" :view="Home" title="Home" />
      <Route path="/teas/:id" :view="TeaPage" title="A tea" />
    </Route>
  </Router>
</template>
```

```vue tab=Layout.vue src/Layout.vue from=frameworks/vue/first/Layout.vue check=no
<script setup lang="ts">
import { Link, Outlet } from '@brishstack/router/vue';
</script>

<template>
  <nav>
    <Link to="/">Home</Link>
    <Link to="/teas/:id" :params="{ id: 'assam' }">Assam</Link>
  </nav>
  <Outlet />
</template>
```

```vue tab=Home.vue src/Home.vue from=frameworks/vue/first/Home.vue check=no
<template>
  <h1>Tea, sorted</h1>
</template>
```

```vue tab=TeaPage.vue src/TeaPage.vue from=frameworks/vue/first/TeaPage.vue check=no
<script setup lang="ts">
defineProps<{ params: { id: string } }>();
</script>

<template>
  <h1>A cup of {{ params.id }}</h1>
</template>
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

```vue tab=App.vue src/App.vue from=frameworks/vue/App.vue mark=1,6-7 check=no
  <Router :error="Failed" :not-found="{ view: 'There is no such page' }">
    <Route path="/" :view="Layout">
      <Route path="/" :view="Home" title="Home" />
      <Route
        path="/teas/:id"
        :load="({ params, signal }) => getTea(params.id, signal)"
        :title="(tea: Tea) => tea.name"
        :view="TeaPage"
      />
    </Route>
  </Router>
```

```vue tab=TeaPage.vue src/TeaPage.vue from=frameworks/vue/TeaPage.vue check=no
<script setup lang="ts">
import type { Tea } from './tea';

defineProps<{ data: Tea }>();
</script>

<template>
  <h1>{{ data.name }}</h1>
  <p>From {{ data.origin }}</p>
</template>
```

```vue tab=Failed.vue src/Failed.vue from=frameworks/vue/Failed.vue check=no
<script setup lang="ts">
defineProps<{ retry: () => void }>();
</script>

<template>
  <h1>That did not work</h1>
  <button type="button" @click="retry">Try again</button>
</template>
```

```ts tab=tea.ts src/tea.ts from=frameworks/tea.ts check=no
export type Tea = { name: string; origin: string };

export async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}
```

In `App.vue`, import `Failed` and `getTea` too. `getTea` stands for your own `fetch`. Without a server for it you see the `Failed` page, and that is right.

- What `load` gives is the `data` of the page.
- `retry` loads again.
- `notFound` shows for an address that no route has.

[More about loading](loading.md)

## How do I …

In `<script setup>`, `const router = useRouter()`. Its `state` is live in a template, a `computed` and a `watch`. Then:

| I want to | Write |
| --- | --- |
| open a page from my code | `router.go('/teas/:id', { params: { id: 'assam' } })` |
| go back | `router.back()` |
| show which link is open | CSS: `nav a[aria-current] { font-weight: bold }` |
| show that a page is loading | `router.state.status === 'loading'` |
| read `?sort=price` | `<Route :search="(query: URLSearchParams) => ({ sort: query.get('sort') })" … />`. The page then gets `search.sort` |
| load the code of a page later | `const reports = async () => ({ view: (await import('./Reports.vue')).default })`, and `<Route path="/reports" :lazy="reports" />` |
| ask before unsaved work is lost | `onScopeDispose(router.block(() => changed.value))`. [Unsaved work](moving.md#unsaved-work) |
| open a page only after sign-in | [`before`](sign-in.md) |
| draw pages on a server | [On a server](server.md#with-another-framework) |

Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router :after-move="false">` turns them off.

## Find wrong links while you type

Write the same routes as objects, in a file of their own. TypeScript then knows every path, and code outside the pages can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/vue';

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
declare module '@brishstack/router/vue' {
  interface Register {
    router: typeof router;
  }
}
```

Draw `<RouterView :router="router" />` in place of `<Router>`. The pages stay as they are. [Tags or objects?](components.md#tags-or-objects)

## Good to know

- A page gets only the props it asks for with `defineProps`: `data`, `params` and `search`, and in an `error` page `error` and `retry`.
- Do not take the router apart: with `const { state } = useRouter()`, `state` stays as it was.
- Load a page later with `lazy`, and not with `defineAsyncComponent`: the router could not see its props.
- In a render function, name the path: `h(Link<'/teas/:id'>, { to: '/teas/:id', params: { id } })`.
