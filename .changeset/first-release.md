---
'@brishstack/router': minor
---

First release: a typed router with a core that works in any framework, or none. Nested routes, params, query values, a base path, and normal, `#` or in-memory addresses. Loading data and code with `load` and `lazy`, `redirect` and `notFound`, views for waiting and errors, preloading, and asking before unsaved work is lost. For BrishStack: `RouterView`, `Outlet`, `Link` and `useRouter`. For plain pages: `router.listen()` for ordinary links. After a move, focus, title, scroll and screen readers are taken care of. On a server: `state.code`, `state.redirected`, and `pageData()`, so that the browser starts from the data the server has loaded.
