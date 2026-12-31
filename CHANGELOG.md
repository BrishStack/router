# @brishstack/router

## 0.1.2

### Patch Changes

- ebffac2: A shorter README, with the guides at https://router.brishstack.com.

## 0.1.1

### Patch Changes

- Built and tested with BrishStack's packages from npm. Nothing changes in use.

## 0.1.0

### Minor Changes

- a949141: First release: a typed router with a core that works in any framework, or none. Nested routes, params, query values, a base path, and normal, `#` or in-memory addresses. `state.code` says whether the page is there: 200, 404 or 500. Loading data and code with `load` and `lazy`, `redirect` and `notFound`, views for waiting and errors, preloading, and asking before unsaved work is lost. For BrishStack: `RouterView`, `Outlet`, `Link` and `useRouter`. The same for React, Preact, Vue, Solid, Svelte and Angular, each under its own name: `@brishstack/router/react`. For plain pages: `show()`, and `router.listen()` for ordinary links. After a move, focus, title, scroll and screen readers are taken care of. On a server: `state.redirected`, and `pageData()`, so that the browser starts from the data the server has loaded.
