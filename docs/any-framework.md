# A plain page, or any framework

Your framework may be ready: [React](react.md), [Vue](vue.md), [Solid](solid.md), [Svelte](svelte.md), and [BrishStack](pages.md) itself. This page is for a page without a framework, and for all others.

`@brishstack/router/core` needs no framework and no other package. It keeps what is open in `router.state` and tells you when that changes. On a plain page, `show` draws it. Everywhere else, you do.

| You need | |
| --- | --- |
| `show(router, element)` | on a plain page, all of it: draws what is open, with links, focus, title and scroll |
| `router.state` | what is open. [A new object after each change](moving.md) |
| `router.subscribe(fn)` | runs `fn` after each change, and gives a stop function |
| `state.matches` | what to draw, outermost first. Each has its `view`, exactly as you wrote it in the route, and [`data`, `error` and `status`](loading.md#waiting-and-errors) |
| `router.listen(element)` | makes [ordinary links](moving.md#ordinary-links) open their pages |
| `afterMove(router)` | [focus, title, scroll and screen readers](after-a-move.md) |

## On a plain page

A view is a function that gives an element, a text, or a list of these. `show` draws it:

```ts
import { createRouter, type PlainProps, route, show } from '@brishstack/router/core';

function Tea({ params }: PlainProps) {
  const title = document.createElement('h1');
  title.textContent = `A cup of ${params.id}`;
  return title;
}

const router = createRouter({
  routes: [route('/', { view: () => 'Welcome' }), route('/teas/:id', { view: Tea })],
  notFound: { view: () => 'Nothing here' },
});

show(router, document.querySelector('main')!);
```

| A view gets | |
| --- | --- |
| `data`, `params`, `search` | what `load` gave, and the values of the address |
| `outlet` | an element for [the route inside](routes.md#routes-inside-routes): put it where that should stand |
| `error`, `retry` | in an `error` view |

- A view runs again when what it gets has changed. The ones around it stay as they are.
- Every ordinary link of the page opens its page here, also in a menu outside the element.
- A text is put in as a text, never as markup.
- `show` gives a stop function. `show(router, element, { afterMove: false })` leaves [focus, title and scroll](after-a-move.md) alone.
- A timer that a view starts is yours to stop: `show` only takes its elements away.

### Without a build

A browser finds the package with an import map:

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

Then draw it. The menu is outside, so the app marks the link that is open itself:

```js examples/plain/app.js check=no
// The page that is open, now and after each change, with focus, title, scroll and every link of the page.
show(router, document.querySelector('main'));

// The menu is outside of what the router draws.
function menu({ location, status }) {
  document.getElementById('bar').hidden = status !== 'loading';
  for (const link of document.querySelectorAll('nav a'))
    if (link.getAttribute('href') === location.pathname) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
}
router.subscribe(menu);
menu(router.state);
```

- The server must send the same page for every address. When it only has files, use [`hash()`](moving.md#kinds-of-address).

`examples/plain` is the whole app, with a list, a page that fails and one that is not there: `npm run build`, then `npm run sample:plain`.

## Another framework

This is all that an adapter does. Here it is by hand, without `show`:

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

The ready ones are short and good to copy from: [`src/react`](https://github.com/BrishStack/router/blob/main/src/react/index.ts) is one file. For Preact, try `/react` with `preact/compat`. We have not tested that.
