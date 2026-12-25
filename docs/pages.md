# Pages and links in BrishStack

In a BrishStack app, `RouterView`, `Outlet` and `Link` draw the pages and the links between them.

```tsx
import { createRouter, Link, Outlet, RouterView, route } from '@brishstack/router';
import { render } from '@brishstack/web';

const Shell = () => (
  <>
    <nav>
      <Link to="/">Home</Link> <Link to="/orders">Orders</Link>
    </nav>
    <main>
      <Outlet />
    </main>
  </>
);

const router = createRouter({
  routes: [
    route('/', {
      view: Shell,
      children: [route('/', { view: Home }), route('/orders', { view: Orders })],
    }),
  ],
});

render(() => <RouterView router={router} />, document.body);
```

`RouterView` draws the outermost route, once in an app. `Outlet` draws the next one inside it. `Link` and `useRouter` work anywhere in a `RouterView`, so put a menu in the view of an outer route, as here.

## Views

A view is a component. Anything else, such as a text or an element, is drawn as it is.

```tsx
import type { ErrorProps, ViewProps } from '@brishstack/router';

function Order(props: ViewProps<'/orders/:id', { name: string }, { page: number }>) {
  return <h1>{props.data.name}, page {props.search.page}</h1>;
}

const Failed = (props: ErrorProps) => <button onClick={props.retry}>Try again</button>;
```

| Prop | Is | For |
| --- | --- | --- |
| `data` | what `load` gave | `view` |
| `params` | the params of this route and its parents | every view |
| `search` | the query values of this route and its parents | every view |
| `error` | what was thrown | `error` |
| `retry` | loads the page again | `error` |

- The props are live. Read them where you use them, as `props.data`; taking them apart at the top reads them once.
- A route without a `view` shows the routes inside it.
- The types of `ViewProps` are your word: TypeScript does not compare them with `load`.
- A view stays while its route does. From `/orders/1` to `/orders/2` only the props change, and a parent keeps what was typed in it while the pages inside it change, wait or fail. A view is made anew when another route, a `pending` view or an error takes its place. An address that no route has takes the place of everything.
- An error thrown while a view draws also shows the `error` view of that route, or that of its parent or the router. New data or another page tries the view again. Without an `error` view it goes on to an `ErrorBoundary` of yours, or else to the console.
- When `RouterView` goes away it cleans up after itself. The router goes on; `router.stop()` ends it.

## Link

```tsx
import { Link } from '@brishstack/router';

<Link to="/orders/:id" params={{ id: 42 }} search={{ page: 2 }} hash="items" preload>
  Order 42
</Link>
```

| Prop | Does |
| --- | --- |
| `to` | the path, as it is written in the routes |
| `params`, `search`, `hash` | as in [`router.go`](moving.md) |
| `replace` | takes the place of this page in the history |
| `preload` | gets the page ready when someone points at the link or moves the focus to it. Off by default |

It is a real `<a href>` and takes all that an `<a>` takes: `class`, `ref`, `target`, `onClick`. A plain click goes through the router. The browser keeps clicks with Ctrl, Shift, Alt, Cmd or the middle button, links with `target` or `download`, and a click that your `onClick` stops with `preventDefault()`.

To style the page people are on:

| Attribute | When |
| --- | --- |
| `aria-current="page"` | the link leads to this page. Query values and a hash only count when the link has them |
| `data-active` | this page is it, or below it: `/orders` on `/orders/42`. A link to `/` only on `/` itself |

An `aria-current` of your own wins. Page numbers need that for the first page, whose address may have no number:

```tsx
import { Link } from '@brishstack/router';

<Link to="/orders" search={{ page: 1 }} aria-current={page() === 1 ? 'page' : undefined}>1</Link>
```

## Checked paths

Tell the package about your routes once, next to the router:

```ts
declare module '@brishstack/router' {
  interface Register {
    router: typeof router;
  }
}
```

Now a wrong path, param or query value in a `Link` is a type error, and `useRouter()` knows your routes. Pages can use both, although the router is made of those pages. Without it `to` takes any text, and the params in it are still checked.

## useRouter

```tsx
import { useRouter } from '@brishstack/router';

function Header() {
  const router = useRouter();
  return <p>{router.state.status === 'loading' ? 'Loading…' : router.state.title}</p>;
}
```

It gives the router of the `RouterView` around it. Its `state` is live: what reads it follows each move. [All it can do](moving.md).
