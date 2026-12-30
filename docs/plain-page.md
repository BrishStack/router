# A page without a framework

Ordinary HTML and one script. The links on your page open their pages without a page load.

## 1. Have a menu, and a place for the page

```html index.html check=no
<nav><a href="/">Home</a> <a href="/teas/assam">Assam</a></nav>
<main></main>
<script type="module" src="/src/main.ts"></script>
```

No project yet? [Start](https://router.brishstack.com/docs/start) makes this one from an empty folder.

## 2. Write the routes, and show them

A view is a function that gives an element, a text, or a list of these:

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

That is all. `show` draws the page that is open, and every ordinary link opens its page there. [Focus, title and scroll](after-a-move.md) are done too.

## What a view gets

| Name | Is |
| --- | --- |
| `data`, `params`, `search` | what `load` gave, and the values of the address |
| `outlet` | an element for [the route inside](routes.md#routes-inside-routes): put it where that should stand |
| `error`, `retry` | in an `error` view |

- A view runs again when what it gets has changed. The ones around it stay as they are.
- A text is put in as a text, never as markup.
- `show` gives a stop function. `show(router, element, { afterMove: false })` leaves [focus, title and scroll](after-a-move.md) alone.
- A timer that a view starts is yours to stop: `show` only takes its elements away.

## Without a build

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

Then draw it. The menu is outside of `main`, so the app marks its open link itself:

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
