# Two samples

`shop` is a small app with a list, a slow page, a page that fails, a sign-in and a form that asks before you leave. A small Node server without a framework draws its first page. In this repository:

```sh
npm ci
npm run sample   # http://localhost:5173/
```

`plain` is a small app on a plain page: `@brishstack/router/core`, no framework, and no build of its own. The browser loads its files as they are.

```sh
npm run build
npm run sample:plain   # http://localhost:5174/
```
