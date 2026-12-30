# Find your framework

One package, with a part for each framework. Take the guide for your app:

| Your app is made with | Import from | Guide |
| --- | --- | --- |
| React | `@brishstack/router/react` | [React](react.md) |
| Preact | `@brishstack/router/preact` | [Preact](preact.md) |
| Vue | `@brishstack/router/vue` | [Vue](vue.md) |
| Solid | `@brishstack/router/solid` | [Solid](solid.md) |
| Svelte | `@brishstack/router/svelte` | [Svelte](svelte.md) |
| Angular | `@brishstack/router/angular` | [Angular](angular.md) |
| BrishStack | `@brishstack/router` | [Routes as components](components.md) |
| no framework | `@brishstack/router/core` | [A page without a framework](plain-page.md) |
| something else | `@brishstack/router/core` | this page |

Your app loads only the part that you import.

## Another framework

`@brishstack/router/core` needs no framework and no other package. It keeps what is open in `router.state`, and tells you when that changes. You draw it.

| You need | |
| --- | --- |
| `router.state` | what is open. [A new object after each change](moving.md) |
| `router.subscribe(fn)` | runs `fn` after each change, and gives a stop function |
| `state.matches` | what to draw, outermost first. Each has its `view`, exactly as you wrote it in the route, and [`data`, `error` and `status`](loading.md#waiting-and-errors) |
| `router.listen(element)` | makes [ordinary links](moving.md#ordinary-links) open their pages |
| `afterMove(router)` | [focus, title, scroll and screen readers](after-a-move.md) |

## An example by hand

This draws the page that is open, with nothing but the table above:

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

Three steps work everywhere:

1. Keep `router.state` where the framework sees that it changed, and set it anew in `router.subscribe`. Give the whole page the same one.
2. Draw `matches[0]`, and let its view draw the next one inside it. Keep a view while its route and `status` stay the same.
3. Call `router.listen(document)` and `afterMove(router)`. When the framework draws at once in `subscribe`, call `afterMove` before it. When it draws a moment later, call `afterMove` after it.

The ready ones are short and good to copy from: [`src/libraries/react`](https://github.com/BrishStack/router/blob/main/src/libraries/react/index.ts) is one file.
