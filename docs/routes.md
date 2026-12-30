# Routes and paths

A route says which address shows what. The router finds the one that matches.

```ts
import { createRouter, route } from '@brishstack/router/core';

const router = createRouter({
  routes: [route('/', { view: Home }), route('/files/*path', { view: Files })],
});
```

Try it. Each link below leads to an address, and the line under it says which route has it:

```tsx live height=260
import { createRouter, Link, memory, RouterView, route, useRouter } from '@brishstack/router';

function Found() {
  const router = useRouter();
  return (
    <div class="card gap-1 p-4 font-mono text-sm">
      <p>{router.state.location.pathname}</p>
      <p>route {router.state.matches.at(-1)?.path}</p>
      <p>params {JSON.stringify(router.state.params)}</p>
    </div>
  );
}

const router = createRouter({
  history: memory('/teas/assam'),
  routes: [
    route('/teas/new', { view: Page }),
    route('/teas/:id', { view: Page }),
    route('/files/*path', { view: Page }),
  ],
});

function Page() {
  return (
    <div class="grid w-full max-w-md gap-4">
      <nav class="flex flex-wrap gap-4 underline">
        <Link to="/teas/:id" params={{ id: 'assam' }}>A tea</Link>
        <Link to="/teas/new">New</Link>
        <Link to="/files/*path" params={{ path: '2026/rain.pdf' }}>A file</Link>
      </nav>
      <Found />
    </div>
  );
}

export default () => <RouterView router={router} afterMove={false} />;
```

`/teas/new` fits `/teas/:id` too, but plain text is the better match.

The examples here keep their address in memory, so that they leave the address and the focus of this page alone. In your app, leave out `history` and `afterMove`.

| Part | Matches | Example |
| --- | --- | --- |
| `/orders` | this text, in any script | `/orders` |
| `/:id` | one part | `/42` gives `{ id: '42' }` |
| `/:lang?` | one part, or nothing | `/:lang?/about` also matches `/about` |
| `/*path` | everything after it, or nothing; only at the end | `/a/b` gives `{ path: 'a/b' }` |

- The best match wins, in whatever order you write the routes: text, then `:id`, then `*path`. Two routes that match the same addresses are an error at the start.
- A `/` at the end of an address makes no difference. Capital letters do.
- An address that is wrongly encoded is not found. It never throws.

## Routes inside routes

```ts
import { route } from '@brishstack/router/core';

route('/orders', { view: Orders, children: [route('/', { view: AllOrders }), route('/:id', { view: Order })] });
```

`/orders/42` gives two matches, `Orders` and then `Order`, to draw one inside the other. An inner `/` shows at the parent's own address. A `/` with children and no path of its own only holds them together: good for a layout that several pages share.

Here `Account` is the outer page. Its menu, and what you type in its field, stay while the part inside changes:

```tsx live height=270
import { createRouter, Link, memory, Outlet, RouterView, route } from '@brishstack/router';

const Account = () => (
  <div class="grid w-full max-w-md gap-4">
    <nav class="flex gap-4 underline" aria-label="Account">
      <Link to="/account" class="aria-[current]:font-semibold">Orders</Link>
      <Link to="/account/address" class="aria-[current]:font-semibold">Address</Link>
    </nav>
    <input class="input" aria-label="A note" placeholder="Type here, then open the other page" />
    <div class="card p-4">
      <Outlet />
    </div>
  </div>
);

const router = createRouter({
  history: memory('/account'),
  routes: [
    route('/account', {
      view: Account,
      children: [
        route('/', { view: () => <p>You have not ordered anything yet.</p> }),
        route('/address', { view: () => <p>12 Garden Road, Sylhet</p> }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

## Query values

`search` turns the query text into values. A route also gets those of its parents.

```ts
import { route } from '@brishstack/router/core';

route('/orders', { search: (q) => ({ page: Number(q.get('page') ?? 1) }) });
```

The view gets them as `props.search`, already as numbers and texts of the right kind. [Recipes](recipes.md#a-filter-in-the-address) has a filter made with it.

The text comes from the address bar, so anyone can change it: check it there. When `search` throws, the route shows its `error` view.

The values must be plain JSON: texts, numbers, true, false, `null`, lists and objects of these, and dates. The router compares them to see what changed. A `Set`, `Map` or `BigInt` is an error.

## As tags

You can write the same routes [as components](components.md): `<Route path="/orders" view={Orders} />`.

## Options of a route

| Option | Does |
| --- | --- |
| `view` | what to show |
| `search` | turns the query text into values |
| `before`, `load`, `lazy`, `pending`, `error` | [loading data](loading.md) |
| `title` | the title of the page: a text, or a function of what `load` gave. That of the innermost route is `state.title` |
| `children` | the routes inside it |

Write `search`, then `load`, then `title`: TypeScript reads them in that order.

## Options of `createRouter`

| Option | Does | Default |
| --- | --- | --- |
| `routes` | the routes | |
| `base` | where the app is on its site, such as `/app` | the top |
| `notFound` | `{ view, title }` for an address that no route has, and after `throw notFound()`. `title` is a text, or a function that gives one | nothing |
| `pending`, `error` | these views for routes that have none | nothing |
| `pendingAfter` | how long the old page stays before `pending` shows, in milliseconds | 500 |
| `history` | where addresses are kept, [see here](moving.md#kinds-of-address) | `browser()` |
| `data` | what a server has loaded for the first page, [see here](server.md#the-data) | nothing |
