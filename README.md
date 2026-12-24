# @brishstack/router

A typed router with a core that works in any framework, or none.

## Status

Under construction, and **not released**. Ready: the core, with matching, typed paths, query values, history and loading. Next: the BrishStack components.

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

- [Routes and paths](docs/routes.md)
- [Moving and addresses](docs/moving.md)
- [Loading data](docs/loading.md)

## Licence

[MIT](LICENSE)
