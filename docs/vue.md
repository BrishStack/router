# Vue

Everything the router does, drawn by Vue: `Router`, `Route`, `RouterView`, `Outlet`, `Link` and `useRouter`. The import brings the rest too, such as `createRouter` and `redirect`.

```sh
npm install @brishstack/router
```

## A whole app

```vue App.vue from=frameworks/vue/App.vue check=no
<script setup lang="ts">
import { Route, Router } from '@brishstack/router/vue';
import { getTea, type Tea } from '../tea';
import Failed from './Failed.vue';
import Home from './Home.vue';
import Shell from './Shell.vue';
import TeaPage from './TeaPage.vue';
</script>

<template>
  <Router :error="Failed" :not-found="{ view: 'There is no such page' }">
    <Route path="/" :view="Shell">
      <Route path="/" :view="Home" title="Home" />
      <Route
        path="/teas/:id"
        :load="({ params, signal }) => getTea(params.id, signal)"
        :title="(tea: Tea) => tea.name"
        :view="TeaPage"
      />
    </Route>
  </Router>
</template>
```

```vue Shell.vue from=frameworks/vue/Shell.vue check=no
<script setup lang="ts">
import { Link, Outlet, useRouter } from '@brishstack/router/vue';

const router = useRouter();
</script>

<template>
  <nav>
    <Link to="/">Home</Link>
    <Link to="/teas/:id" :params="{ id: 'assam' }">Assam</Link>
  </nav>
  <main :aria-busy="router.state.status === 'loading'">
    <Outlet />
  </main>
</template>
```

```vue TeaPage.vue from=frameworks/vue/TeaPage.vue check=no
<script setup lang="ts">
import type { Tea } from '../tea';

defineProps<{ data: Tea }>();
</script>

<template>
  <h1>{{ data.name }}</h1>
  <p>From {{ data.origin }}</p>
</template>
```

```vue Failed.vue from=frameworks/vue/Failed.vue check=no
<script setup lang="ts">
defineProps<{ retry: () => void }>();
</script>

<template>
  <h1>That did not work</h1>
  <button type="button" @click="retry">Try again</button>
</template>
```

`Home.vue` holds an `<h1>`, and `getTea` in `tea.ts` asks your server with `fetch`. Start it as every Vue app:

```ts main.ts check=no
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
```

This app is a file of our tests, which run it in Chromium, Firefox and WebKit.

- `Shell` holds the menu. The page that is open stands where its `Outlet` is.
- `load` gets the data before the page shows. When it fails, the `error` view shows, and `retry` tries again.
- Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `:after-move="false"` on `<Router>` turns them off.

`<Route>` takes the [options of a route](routes.md#options-of-a-route), and `<Router>` those of `createRouter`, such as `base`.

## Checked links, and a router outside the pages

Write the routes as objects, and TypeScript knows every path. Your other code can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/vue';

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

declare module '@brishstack/router/vue' {
  interface Register {
    router: typeof router;
  }
}
```

Then draw `<RouterView :router="router" />` in place of `<Router>`. Now a wrong path in a `Link` is a mistake. [Tags or objects?](components.md#tags-or-objects)

## On a server

Use objects, and make [a new router for each request](server.md). Wait for `ready()`, then draw:

```ts check=no
import { memory, pageData, RouterView } from '@brishstack/router/vue';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = await renderToString(createSSRApp({ render: () => h(RouterView, { router }) }));
const data = pageData(router);
```

In the browser, start from the data that came with the page:

```ts check=no
import { RouterView } from '@brishstack/router/vue';
import { createSSRApp, h } from 'vue';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
createSSRApp({ render: () => h(RouterView, { router }) }).mount('#app');
```

## What to know

- **A view gets only the props it asks for:** `defineProps` with some of `data`, `params`, `search`, and in an `error` view `error` and `retry`.
- **`useRouter()`** gives the router. Its `state` is live in a template, a `computed` and a `watch`. Do not take it apart: `const { state } = useRouter()` stays as it was.
- **Load a page later** with [`lazy`](loading.md) of the route, and not with `defineAsyncComponent`: the router could not see its props.
- **Unsaved work:** `onScopeDispose(router.block(() => changed.value))`. [Unsaved work](moving.md#unsaved-work)
- In a render function, name the path: `h(Link<'/teas/:id'>, { to: '/teas/:id', params: { id } })`.
- It needs Vue 3.5.
