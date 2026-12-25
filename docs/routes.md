# Routes and paths

A route says which address shows what. The router finds the one that matches.

```ts
import { createRouter, route } from '@brishstack/router/core';

const router = createRouter({
  routes: [route('/', { view: Home }), route('/files/*path', { view: Files })],
});
```

| Part | Matches | Example |
| --- | --- | --- |
| `/orders` | this text, in any script | `/orders` |
| `/:id` | one part | `/42` gives `{ id: '42' }` |
| `/:lang?` | one part, or nothing | `/:lang?/about` also matches `/about` |
| `/*path` | everything after it, or nothing; only at the end | `/a/b` gives `{ path: 'a/b' }` |

- The best match wins, in whatever order you write the routes: text, then `:id`, then `*path`. Two routes that match the same addresses are an error at the start.
- A `/` at the end of an address makes no difference. Capital letters do.
- An address that is wrongly encoded is not found. It never throws.

## Routes inside routes

```ts
import { route } from '@brishstack/router/core';

route('/orders', { view: Orders, children: [route('/', { view: AllOrders }), route('/:id', { view: Order })] });
```

`/orders/42` gives two matches, `Orders` and then `Order`, to draw one inside the other. An inner `/` shows at the parent's own address. A `/` with children and no path of its own only holds them together: good for a layout that several pages share.

## Query values

`search` turns the query text into values. A route also gets those of its parents.

```ts
import { route } from '@brishstack/router/core';

route('/orders', { search: (q) => ({ page: Number(q.get('page') ?? 1) }) });
```

The text comes from the address bar, so anyone can change it: check it there. When `search` throws, the route shows its `error` view.

The values must be plain JSON: texts, numbers, true, false, `null`, lists and objects of these, and dates. The router compares them to see what changed. A `Set`, `Map` or `BigInt` is an error.

## Options of a route

| Option | Does |
| --- | --- |
| `view` | what to show |
| `search` | turns the query text into values |
| `before`, `load`, `lazy`, `pending`, `error` | [loading data](loading.md) |
| `title` | the title of the page: a text, or a function of what `load` gave. That of the innermost route is `state.title` |
| `children` | the routes inside it |

Write `search`, then `load`, then `title`: TypeScript reads them in that order.

## Options of the router

| Option | Does | Default |
| --- | --- | --- |
| `routes` | the routes | |
| `base` | where the app is on its site, such as `/app` | the top |
| `notFound` | `{ view, title }` for an address that no route has, and after `throw notFound()` | nothing |
| `pending`, `error` | these views for routes that have none | nothing |
| `pendingAfter` | how long the old page stays before `pending` shows, in milliseconds | 500 |
| `history` | where addresses are kept, [see here](moving.md#kinds-of-address) | `browser()` |
| `data` | what a server has loaded for the first page, [see here](server.md#the-data) | nothing |
