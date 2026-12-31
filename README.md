<img src="https://raw.githubusercontent.com/BrishStack/router/main/logo/router-icon.svg" alt="" width="72" height="72">

# @brishstack/router

A router that knows your routes: a wrong path or a missing value is a type error. For React, Preact, Vue, Solid, Svelte, Angular, BrishStack, or a plain page.

[![npm version](https://img.shields.io/npm/v/@brishstack/router)](https://www.npmjs.com/package/@brishstack/router)
[![Checks](https://github.com/BrishStack/router/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/router/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/router)](https://github.com/BrishStack/router/blob/main/LICENSE)

[Documentation](https://router.brishstack.com) · [Get started](https://router.brishstack.com/docs/start) · [Try your routes](https://router.brishstack.com/docs/viewer)

- **Links that cannot be wrong.** TypeScript checks every path and its values.
- **Data before the page.** Routes load what they need, cancel what is no longer wanted, and can load ahead.
- **Tags or functions.** Write routes as components or as plain objects.
- **Everything after a move:** focus, title and scroll place.
- **On a server too**, with the data in the first page.
- **Small and alone.** No dependencies, and about 8 kB in an app with a framework.

## Install

```sh
npm install @brishstack/router
```

| Your app | Import from | Guide |
| --- | --- | --- |
| React | `@brishstack/router/react` | [React](https://router.brishstack.com/docs/react) |
| Preact | `@brishstack/router/preact` | [Preact](https://router.brishstack.com/docs/preact) |
| Vue | `@brishstack/router/vue` | [Vue](https://router.brishstack.com/docs/vue) |
| Solid | `@brishstack/router/solid` | [Solid](https://router.brishstack.com/docs/solid) |
| Svelte | `@brishstack/router/svelte` | [Svelte](https://router.brishstack.com/docs/svelte) |
| Angular | `@brishstack/router/angular` | [Angular](https://router.brishstack.com/docs/angular) |
| BrishStack | `@brishstack/router` | [Pages and links](https://router.brishstack.com/docs/pages) |
| a plain page, a server, anything else | `@brishstack/router/core` | [Start](https://router.brishstack.com/docs/start) |

## Use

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

## Guides

- [Routes and paths](https://router.brishstack.com/docs/routes), [routes as components](https://router.brishstack.com/docs/components) and [moving](https://router.brishstack.com/docs/moving)
- [Loading data](https://router.brishstack.com/docs/loading), [sign-in and rights](https://router.brishstack.com/docs/sign-in) and [recipes](https://router.brishstack.com/docs/recipes)
- [On a server](https://router.brishstack.com/docs/server) and [testing](https://router.brishstack.com/docs/testing)
- [Coming from React Router](https://router.brishstack.com/docs/from-react-router), and [when something does not work](https://router.brishstack.com/docs/not-working)

## Size

Minified and gzipped, without the framework beside it. A check fails when it grows past a limit.

| | |
| --- | --- |
| `createRouter`, `route` | 5.3 kB |
| on a plain page, with `show` | 6.9 kB |
| in BrishStack, with `RouterView`, `Outlet` and `Link` | 7.8 kB |
| in React, Preact, Vue or Solid, with tags | 7.9 to 8.2 kB |

Two whole samples are in [examples](https://github.com/BrishStack/router/tree/main/examples).

## Status

Version `0.x`: the API can still change in a minor release, and the [changelog](https://github.com/BrishStack/router/blob/main/CHANGELOG.md) says how. Every change is tested in Chromium, Firefox and WebKit. Screen readers and real touch devices have not been tried by hand yet. See [versions](https://github.com/BrishStack/.github/blob/main/VERSIONING.md) and [compatibility](https://github.com/BrishStack/.github/blob/main/COMPATIBILITY.md).

## Help and contributing

- Questions, problems and ideas: [how to get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md)
- Security problems: [report them in private](https://github.com/BrishStack/.github/blob/main/SECURITY.md)
- Changes: [how to contribute](https://github.com/BrishStack/.github/blob/main/CONTRIBUTING.md)

## License

[MIT](https://github.com/BrishStack/router/blob/main/LICENSE)
