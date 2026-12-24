---
'@brishstack/router': minor
---

First release: a typed router with a core that works in any framework, or none. Nested routes, params, query values, a base path, and normal, `#` or in-memory addresses. `state.code` says whether the page is there: 200, 404 or 500. Loading data and code with `load` and `lazy`, `redirect` and `notFound`, views for waiting and errors, preloading, and asking before unsaved work is lost. For BrishStack: `RouterView`, `Outlet`, `Link` and `useRouter`. For plain pages and other frameworks: `router.listen()` for ordinary links, and a guide with an adapter for React to copy. After a move, focus, title, scroll and screen readers are taken care of. On a server: `state.redirected`, and `pageData()`, so that the browser starts from the data the server has loaded.
