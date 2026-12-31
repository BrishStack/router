# @brishstack/router

A typed router with a core that works in any framework, or none.

## Status

The first release is `0.1.0`. Until `1.0.0`, a minor release may change the API. It has the core, with matching, typed paths, query values, history and loading; the BrishStack components; rendering on a server; and adapters for React, Preact, Vue, Solid, Svelte and Angular.

## Which import

| Import | For |
| --- | --- |
| `@brishstack/router` | BrishStack apps |
| `@brishstack/router/react`, `/preact`, `/vue`, `/solid`, `/svelte`, `/angular` | an app in that framework |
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
import { render } from '@brishstack/web';

render(() => <RouterView router={router} />, document.body);

<Link to="/orders/:id" params={{ id: 42 }}>Order 42</Link>
```

- [Routes and paths](docs/routes.md)
- [Routes as components](docs/components.md)
- In [React](docs/react.md), [Preact](docs/preact.md), [Vue](docs/vue.md), [Solid](docs/solid.md), [Svelte](docs/svelte.md) and [Angular](docs/angular.md)
- [Moving and addresses](docs/moving.md)
- [Loading data](docs/loading.md)
- [Pages and links in BrishStack](docs/pages.md)
- [After a move: focus, title, scroll](docs/after-a-move.md)
- [On a server](docs/server.md)
- [A page without a framework](docs/plain-page.md), and [any framework](docs/any-framework.md)
- [Sign-in and rights](docs/sign-in.md)
- [Recipes](docs/recipes.md)
- [Testing](docs/testing.md)
- [Coming from React Router](docs/from-react-router.md)
- [When something does not work](docs/not-working.md)

## Size

What an app loads, minified and gzipped, without the framework beside it. `npm run size` measures it, and fails when it grows past a limit.

| | |
| --- | --- |
| `createRouter`, `route` | 5.3 kB |
| the same with `afterMove` | 6.5 kB |
| in BrishStack: `createRouter`, `route`, `RouterView`, `Outlet`, `Link` | 7.8 kB |
| the same as tags, with `Router` and `Route` | 8.1 kB |
| in React, Preact, Vue or Solid, with tags | 7.9 to 8.2 kB |
| on a plain page: `createRouter`, `route`, `show` | 6.9 kB |
| `pageData`, only on a server | 0.8 kB |

## Two samples

`examples/shop` is a small app with a list, a slow page, a page that fails, a sign-in and a form that asks before you leave. A small Node server without a framework draws its first page. With [`BrishStack/js`](https://github.com/BrishStack/js) checked out and built beside this repository:

```sh
npm ci
npm run sample   # http://localhost:5173/
```

`examples/plain` is a small app on a plain page: `@brishstack/router/core`, no framework, and no build of its own. The browser loads its files as they are.

```sh
npm run build
npm run sample:plain   # http://localhost:5174/
```

## Help and versions

- [Help and feedback](https://github.com/BrishStack/.github/blob/main/SUPPORT.md): tell us how it went, also when nothing broke
- [Versions](https://github.com/BrishStack/.github/blob/main/VERSIONING.md), [compatibility](https://github.com/BrishStack/.github/blob/main/COMPATIBILITY.md) and the [roadmap](https://github.com/BrishStack/.github/blob/main/ROADMAP.md)
- [Security](https://github.com/BrishStack/.github/blob/main/SECURITY.md): report a problem in private
- [Contributing](https://github.com/BrishStack/.github/blob/main/CONTRIBUTING.md) and [who decides](https://github.com/BrishStack/.github/blob/main/GOVERNANCE.md)

## Licence

[MIT](LICENSE)
