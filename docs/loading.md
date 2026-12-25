# Loading data

A route can get its data before its page shows, and keep people off a page. It also says what to show while they wait, and when it fails.

```ts
import { notFound, redirect, route } from '@brishstack/router/core';

route('/orders/:id', {
  view: Order,
  before: () => {
    if (!user) throw redirect('/sign-in');
  },
  load: async ({ params, signal }) => {
    const answer = await fetch(`/api/orders/${encodeURIComponent(params.id)}`, { signal });
    if (answer.status === 404) throw notFound();
    if (!answer.ok) throw new Error(`The server said ${answer.status}`);
    return answer.json();
  },
  title: (order) => `Order ${order.number}`,
  pending: Loading,
  error: Failed,
});
```

Params are decoded, so one from a link can hold `../` or `?`. Encode it, as here, when you put it in another address.

What `load` gives is `data` in the match, next to `view`. The old page stays until the new one is ready, and the address changes together with the page.

## In which order

1. Each `before`, parents first, one after another. It runs on every move, also when the data is still there. Nothing loads until all are done.
2. Each `load`, all at the same time.
3. The page shows.

Someone who moves on before that cancels it: `signal` ends, and a late answer is never shown.

`before` keeps people off a page, but it runs in their browser. [The server must check too](server.md#who-may-see-it).

## What they get

| | |
| --- | --- |
| `params` | the params of this route and its parents |
| `search` | the query values of this route and its parents |
| `location` | the address that opens |
| `signal` | ends when the page is no longer wanted |
| `parent` | only in `load`: a promise of what the parent loads. Waiting for it makes this one start later |

## When it loads again

A route keeps its data while its own path, params and query values stay the same. So a move from `/orders/1` to `/orders/2` does not load `/orders` again. After a change on the server, call `router.reload()`: it loads the whole page again and keeps showing the old one until then.

## Waiting and errors

| `match.status` | `match.view` is | Also there |
| --- | --- | --- |
| `ready` | the `view` | `data` |
| `pending` | the `pending` view | |
| `error` | the `error` view | `error`, what was thrown |

- `pending` shows after half a second, or at once on the first page. Change that with `pendingAfter`.
- Both take the place of the route that waits or failed. The routes inside it do not show. Parents that were on the page already, or are ready, stay as they are, so a menu keeps working. While a parent itself waits, its own `pending` view shows.
- A route without one of its own uses that of the nearest parent, and then that of the router. An `error` view may also come from the `lazy` file of the route or a parent; what is written in the route goes first. An error that no view shows is reported in the console.
- `match.errorView` is what to show when drawing the `view` itself fails. `RouterView` does that for you.
- `throw notFound()` shows the router's `notFound` view in that place, and makes `state.code` 404.

## Code that loads later

```ts
import { route } from '@brishstack/router/core';

route('/reports', { lazy: () => import('./reports.js') });
```

```ts
// reports.js
export const view = Reports;
export const load = () => fetch('/api/reports').then((answer) => answer.json());
```

The file can bring `view`, `load`, `title` and `error`. It loads once, and again if that failed. `search`, `before`, `pending` and `children` stay in the route, because they are needed before the file is there.

## Before it is needed

```ts
link.addEventListener('pointerenter', () => router.preload('/orders/:id', { params: { id: 42 } }));
```

In BrishStack: `<Link preload>`. It runs `before` and `load` and keeps the result for 30 seconds, for one visit. It changes nothing on the page. When it fails, opening the page tries again, also when the page had opened already.
