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
| `state` | what is open: `location`, `matches`, `params`, `search` and `found` |
| `subscribe(fn)` | runs `fn` with the new state after each move; it returns a stop function |

- Params are encoded for you. An empty one, `.` and `..` are refused: a browser would open another page.
- `visit()` is safe with an address from a link: `//other.site` and `javascript:` throw.
- `state` is a new object after each move, so React's `useSyncExternalStore` and others like it can use it as it is.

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
