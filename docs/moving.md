# Moving and addresses

```ts
router.go('/orders/:id', { params: { id: 42 }, search: { page: 2 }, hash: 'items' });
router.go('/orders', { replace: true });
router.back();

const next = new URLSearchParams(location.search).get('next');
router.visit(next ?? '/');
```

| | Does |
| --- | --- |
| `go(path, …)` | opens a path as it is written in the routes; TypeScript checks it |
| `href(path, …)` | gives its address, for a link |
| `visit(address)` | opens a whole address, `base` included; it throws for one outside the app |
| `back()` | goes back |
| `preload(path, …)` | gets a page ready, [see here](loading.md#before-it-is-needed) |
| `reload()` | loads everything on this page again |
| `ready()` | a promise of the state, once nothing is loading |
| `block(when, ask)` | keeps people on a page, [see below](#unsaved-work) |
| `state` | what is open: `status`, `location`, `matches`, `params`, `search`, `title` and `found` |
| `subscribe(fn)` | runs `fn` with the new state after each change; it returns a stop function |

- Params are encoded for you. An empty one, `.` and `..` are refused: a browser would open another page.
- `visit()` is safe with an address from a link: `//other.site` and `javascript:` throw.
- `state` is a new object after each move, so React's `useSyncExternalStore` and others like it can use it as it is.

## Unsaved work

```ts
const unblock = router.block(
  () => form.changed,
  (to) => myDialog(`Leave without saving, and open ${to.pathname}?`),
);
```

While the first function says true, every move to another page asks the second one, Back included. It gives true to leave, or a promise of it. Without a second function people stay. A change of only the query or the hash does not ask.

When the tab closes or the page reloads, the browser asks with its own words. No site can change those, and some browsers only ask after the page was used.

## Kinds of address

| | Address | For |
| --- | --- | --- |
| `browser()` | `/orders/42` | most apps; the server must send the same page for each address |
| `hash()` | `/index.html#/orders/42` | a server that only has files |
| `memory('/orders')` | none that shows | tests, and rendering on a server |

```ts
import { createRouter, hash } from '@brishstack/router/core';

createRouter({ routes, history: hash() });
```
