# @brishstack/router

A typed router with a core that works in any framework, or none.

## Status

Under construction, and **not released**. Ready: the core, with matching, typed paths, query values, history and loading, the BrishStack components, and rendering on a server. Next: a plain JavaScript app and a React app as proof, and a full review.

## Which import

| Import | For |
| --- | --- |
| `@brishstack/router` | BrishStack apps |
| `@brishstack/router/core` | plain JavaScript, servers, any other framework |

## A first look

```ts
import { createRouter, route } from '@brishstack/router/core';

const router = createRouter({
  routes: [
    route('/', { view: Home }),
    route('/orders', {
      view: Orders,
      search: (q) => ({ page: Number(q.get('page') ?? 1) }),
      children: [route('/:id', { view: Order })],
    }),
  ],
  notFound: { view: Missing },
});

router.subscribe((state) => draw(state.matches));
router.go('/orders/:id', { params: { id: 42 } }); // a wrong path or param is a type error
```

`view` can be anything: a component, a function, a text. The router hands it back in `state.matches`, outermost first, and you draw it.

In a BrishStack app the components draw it:

```tsx
import { Link, RouterView } from '@brishstack/router';

render(() => <RouterView router={router} />, document.body);

<Link to="/orders/:id" params={{ id: 42 }}>Order 42</Link>
```

- [Routes and paths](docs/routes.md)
- [Moving and addresses](docs/moving.md)
- [Loading data](docs/loading.md)
- [Pages and links in BrishStack](docs/pages.md)
- [After a move: focus, title, scroll](docs/after-a-move.md)
- [On a server](docs/server.md)

## A sample shop

`examples/shop` is a small app with a list, a slow page, a page that fails, a sign-in and a form that asks before you leave. A small Node server without a framework draws its first page. With [`BrishStack/js`](https://github.com/BrishStack/js) checked out and built beside this repository:

```sh
npm ci
npm run sample   # http://localhost:5173/
```

## Licence

[MIT](LICENSE)
