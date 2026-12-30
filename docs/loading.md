# Loading data

A route can get its data before its page shows, and keep people off a page. It also says what to show while they wait, and when it fails.

```ts
import { notFound, redirect, route } from '@brishstack/router/core';

route('/orders/:id', {
  view: Order,
  before: () => {
    if (!user) throw redirect('/sign-in');
  },
  load: async ({ params, signal }) => {
    const answer = await fetch(`/api/orders/${encodeURIComponent(params.id)}`, { signal });
    if (answer.status === 404) throw notFound();
    if (!answer.ok) throw new Error(`The server said ${answer.status}`);
    return answer.json();
  },
  title: (order) => `Order ${order.number}`,
  pending: Loading,
  error: Failed,
});
```

Try it. The first tea takes a second, the second one has a mistake, and the third is not there:

```tsx live height=300
import { createRouter, type ErrorProps, Link, memory, notFound, Outlet, RouterView, route, useRouter, type ViewProps } from '@brishstack/router';

const teas: Record<string, string> = { assam: 'Strong and malty.', sencha: 'Fresh and grassy.' };
let broken = true;

async function getTea(id: string) {
  await new Promise((done) => setTimeout(done, 1000)); // a slow server
  if (id === 'sencha' && broken) {
    broken = false; // it works the second time
    throw new Error('The server said 503');
  }
  if (!teas[id]) throw notFound();
  return { name: id, about: teas[id] };
}

function Layout() {
  const router = useRouter();
  return (
    <div class="grid w-full max-w-md gap-4">
      <nav class="flex gap-4 underline">
        <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
        <Link to="/teas/:id" params={{ id: 'sencha' }}>Sencha</Link>
        <Link to="/teas/:id" params={{ id: 'coffee' }}>Coffee</Link>
      </nav>
      <div class="card min-h-24 gap-2 p-4" aria-busy={String(router.state.status === 'loading')}>
        <Outlet />
      </div>
    </div>
  );
}
const Tea = (props: ViewProps<'/teas/:id', { name: string; about: string }>) => (
  <p><b class="capitalize">{props.data.name}</b>: {props.data.about}</p>
);
const Failed = (props: ErrorProps) => (
  <>
    <p class="text-danger-text">{(props.error as Error).message}</p>
    <button type="button" class="btn btn-outline btn-sm w-fit" onClick={props.retry}>Try again</button>
  </>
);

const router = createRouter({
  history: memory('/'),
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: () => <p>Choose a tea.</p> }),
        route('/teas/:id', {
          view: Tea,
          load: ({ params }) => getTea(params.id),
          pending: () => <p>Loading …</p>,
          error: Failed,
        }),
        route('/*rest', { before: () => { throw notFound(); } }),
      ],
    }),
  ],
  notFound: { view: () => <p>We have no such tea.</p> },
});

export default () => <RouterView router={router} afterMove={false} />;
```

The old page stays for half a second, then `Loading …` takes its place. The menu around it is there all the time.

The examples here keep their address in memory, so that they leave the address and the focus of this page alone. In your app, leave out `history` and `afterMove`.

Params are decoded, so one from a link can hold `../` or `?`. Encode it, as here, when you put it in another address.

What `load` gives is `data` in the match, next to `view`. The old page stays until the new one is ready, and the address changes together with the page.

## In which order

1. Each `before`, parents first, one after another. It runs on every move, also when the data is still there. Nothing loads until all are done.
2. Each `load`, all at the same time.
3. The page shows.

Someone who moves on before that cancels it: `signal` ends, and a late answer is never shown.

`before` keeps people off a page, but it runs in their browser. [The server must check too](server.md#who-may-see-it).

## What they get

| | |
| --- | --- |
| `params` | the params of this route and its parents |
| `search` | the query values of this route and its parents |
| `location` | the address that opens |
| `signal` | ends when the page is no longer wanted |
| `parent` | only in `load`: a promise of what the parent loads. Waiting for it makes this one start later |

## When it loads again

A route keeps its data while its own path, params and query values stay the same. So a move from `/orders/1` to `/orders/2` does not load `/orders` again. After a change on the server, call `router.reload()`: it loads the whole page again and keeps showing the old one until then.

## Waiting and errors

| `match.status` | `match.view` is | Also there |
| --- | --- | --- |
| `ready` | the `view` | `data` |
| `pending` | the `pending` view | |
| `error` | the `error` view | `error`, what was thrown |

- `pending` shows after half a second, or at once on the first page. Change that with `pendingAfter`.
- Both take the place of the route that waits or failed. The routes inside it do not show. Parents that were on the page already, or are ready, stay as they are, so a menu keeps working. While a parent itself waits, its own `pending` view shows.
- A route without one of its own uses that of the nearest parent, and then that of the router. An `error` view may also come from the `lazy` file of the route or a parent; what is written in the route goes first. An error that no view shows is reported in the console.
- `match.errorView` is what to show when drawing the `view` itself fails. `RouterView` does that for you.
- `throw notFound()` shows the router's `notFound` view in that place, and makes `state.code` 404.

## Code that loads later

```ts
import { route } from '@brishstack/router/core';

route('/reports', { lazy: () => import('./reports.js') });
```

```ts
// reports.js
export const view = Reports;
export const load = () => fetch('/api/reports').then((answer) => answer.json());
```

The file can bring `view`, `load`, `title` and `error`. It loads once, and again if that failed. `search`, `before`, `pending` and `children` stay in the route, because they are needed before the file is there.

## Before it is needed

```ts
link.addEventListener('pointerenter', () => router.preload('/orders/:id', { params: { id: 42 } }));
```

Point at each link for a second, and then press it:

```tsx live height=210
import { signal } from '@brishstack/js';
import { createRouter, Link, memory, Outlet, RouterView, route } from '@brishstack/router';

const [loads, setLoads] = signal(0);
const slow = async () => {
  setLoads(loads() + 1);
  await new Promise((done) => setTimeout(done, 1000));
};

const router = createRouter({
  history: memory('/'),
  routes: [
    route('/', {
      view: () => (
        <div class="grid w-full max-w-md gap-4">
          <nav class="flex gap-4 underline">
            <Link to="/soon" preload>Gets ready first</Link>
            <Link to="/later">Starts at the click</Link>
          </nav>
          <p class="card p-4"><Outlet /></p>
          <p class="text-sm text-quiet">Loaded so far: {loads()}</p>
        </div>
      ),
      children: [
        route('/', { view: 'Home' }),
        route('/soon', { view: 'This one was ready.', load: slow }),
        route('/later', { view: 'This one took a second.', load: slow }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

In BrishStack: `<Link preload>`. It runs `before` and `load` and keeps the result for 30 seconds, for one visit. It changes nothing on the page. When it fails, opening the page tries again, also when the page had opened already.
