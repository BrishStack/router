# Recipes

Short answers to "how do I …". Each one runs here: copy it and change it.

The examples keep their address in memory, so that they leave the address and the focus of this page alone. In your app, leave out `history` and `afterMove`.

## A filter in the address

Then a reload keeps it, Back undoes it, and people can send it to each other.

```tsx live height=330
import { For } from '@brishstack/js';
import { createRouter, Link, memory, RouterView, route, useRouter, type ViewProps } from '@brishstack/router';

const teas = [
  { name: 'Assam', kind: 'black' },
  { name: 'Darjeeling', kind: 'black' },
  { name: 'Sencha', kind: 'green' },
  { name: 'Sylhet green', kind: 'green' },
];
type Filter = { kind: string; name: string };

function Teas(props: ViewProps<'/teas', unknown, Filter>) {
  const router = useRouter();
  // An empty value stays out of the address.
  const filter = (next: Partial<Filter>) => {
    const { kind, name } = { ...props.search, ...next };
    return { kind: kind || undefined, name: name || undefined };
  };
  const found = () =>
    teas.filter(
      ({ kind, name }) =>
        (!props.search.kind || kind === props.search.kind) && name.toLowerCase().includes(props.search.name.toLowerCase()),
    );
  return (
    <div class="grid w-full max-w-md gap-4">
      <input
        class="input"
        aria-label="Name"
        placeholder="Name"
        autocomplete="off"
        value={props.search.name}
        onInput={(event) => router.go('/teas', { search: filter({ name: event.currentTarget.value }), replace: true })}
      />
      <nav class="flex gap-1" aria-label="Kind">
        <For each={['', 'black', 'green']}>
          {(kind) => (
            <Link
              to="/teas"
              search={filter({ kind })}
              class="btn btn-ghost btn-sm capitalize aria-[current]:bg-soft aria-[current]:font-semibold"
              aria-current={props.search.kind === kind ? 'true' : undefined}
            >
              {kind || 'All kinds'}
            </Link>
          )}
        </For>
      </nav>
      <ul class="list-disc ps-5">
        <For each={found()}>{(tea) => <li>{tea.name}</li>}</For>
      </ul>
      <p class="font-mono text-sm text-quiet">{router.state.location.href}</p>
    </div>
  );
}

const router = createRouter({
  history: memory('/teas'),
  routes: [
    route('/teas', {
      view: Teas,
      // Anyone can change the address, so only what is known gets through.
      search: (q) => ({
        kind: ['black', 'green'].find((kind) => kind === q.get('kind')) ?? '',
        name: q.get('name') ?? '',
      }),
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

The name uses `replace`: otherwise Back would take away one letter after another. The kind makes a new place in the history, because choosing it is a step of its own.

### When the server filters

Add a `load` that uses `search`. It runs again at each change, and cancels the request before. Two more things:

- **Put the fields in an outer route, and the list with its `load` in one inside it.** Otherwise a `pending` view takes the place of the fields too, while someone types.
- **Begin with the address that is on its way.** The address changes together with the page, so while the list loads, `props.search` is still the old filter:

```tsx
import { useRouter } from '@brishstack/router';

function useFilter() {
  const router = useRouter();
  return (name: string, value: string) => {
    const { next, location } = router.state;
    const query = new URLSearchParams((next ?? location).search);
    router.go('/teas', { search: { ...Object.fromEntries(query), [name]: value || undefined }, replace: true });
  };
}
```

The [orders of the example office](https://docs.brishstack.com/examples/dashboard/#/orders) work like this.

## Page numbers

```tsx live height=290
import { For } from '@brishstack/js';
import { createRouter, Link, memory, RouterView, route, type ViewProps } from '@brishstack/router';

const orders = Array.from({ length: 23 }, (_, at) => `Order ${at + 1}`);
const SIZE = 5;
const last = Math.ceil(orders.length / SIZE);

const Orders = (props: ViewProps<'/orders', string[], { page: number }>) => (
  <div class="grid w-full max-w-md gap-4">
    <ul class="min-h-32">
      <For each={props.data}>{(order) => <li>{order}</li>}</For>
    </ul>
    <nav class="flex gap-1" aria-label="Pages">
      <For each={Array.from({ length: last }, (_, at) => at + 1)}>
        {(page) => (
          <Link
            to="/orders"
            search={{ page }}
            class="btn btn-ghost btn-sm aria-[current]:bg-soft aria-[current]:font-semibold"
            aria-current={props.search.page === page ? 'page' : undefined}
          >
            {page}
          </Link>
        )}
      </For>
    </nav>
  </div>
);

const router = createRouter({
  history: memory('/orders'),
  routes: [
    route('/orders', {
      view: Orders,
      // `?page=0`, `?page=99` and `?page=tea` all lead to a page that is there.
      search: (q) => ({ page: Math.min(last, Math.max(1, Math.trunc(Number(q.get('page'))) || 1)) }),
      load: ({ search }) => orders.slice((search.page - 1) * SIZE, search.page * SIZE),
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

## Details beside the list

The list is the outer route, and what is open beside it the inner one. The list stays as it is, with its scroll and what was typed in it.

```tsx live height=270
import { For } from '@brishstack/js';
import { createRouter, Link, memory, Outlet, RouterView, route, type ViewProps } from '@brishstack/router';

const teas: Record<string, string> = {
  assam: 'Strong and malty. Four minutes.',
  darjeeling: 'Light, like muscat grapes. Three minutes.',
  sencha: 'Fresh and grassy. Two minutes.',
};

const Teas = () => (
  <div class="grid w-full max-w-lg grid-cols-[9rem_1fr] gap-4">
    <ul class="grid content-start gap-1">
      <For each={Object.keys(teas)}>
        {(id) => (
          <li>
            <Link to="/teas/:id" params={{ id }} class="block rounded-row px-3 py-1.5 capitalize aria-[current]:bg-soft aria-[current]:font-semibold">
              {id}
            </Link>
          </li>
        )}
      </For>
    </ul>
    <div class="card min-h-32 p-4">
      <Outlet />
    </div>
  </div>
);

const router = createRouter({
  history: memory('/teas'),
  routes: [
    route('/teas', {
      view: Teas,
      children: [
        route('/', { view: () => <p class="text-quiet">Choose a tea.</p> }),
        route('/:id', {
          view: (props: ViewProps<'/:id'>) => (
            <div class="grid gap-3">
              <p>{teas[props.params.id]}</p>
              <Link to="/teas" class="underline">Close</Link>
            </div>
          ),
        }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

For a dialog in place of the box, let the view of `/:id` draw one that is open, and call `router.go('/teas')` when it closes. The [dialog of ui](https://ui.brishstack.com/docs/dialog) takes `open` and `onOpenChange`.

## Tabs that Back understands

Tabs that are pages of their own are links, not a `tablist`:

```tsx live height=220
import { For } from '@brishstack/js';
import { createRouter, Link, memory, Outlet, RouterView, route } from '@brishstack/router';

const tabs = [
  ['/settings', 'Profile'],
  ['/settings/letters', 'Letters'],
  ['/settings/payment', 'Payment'],
] as const;

const Settings = () => (
  <div class="grid w-full max-w-md gap-4">
    <nav class="flex gap-4 border-b border-line" aria-label="Settings">
      <For each={tabs}>
        {([to, text]) => (
          <Link to={to} class="-mb-px border-b-2 border-transparent py-2 aria-[current]:border-ink aria-[current]:font-semibold">
            {text}
          </Link>
        )}
      </For>
    </nav>
    <Outlet />
  </div>
);

const router = createRouter({
  history: memory('/settings'),
  routes: [
    route('/settings', {
      view: Settings,
      children: [
        route('/', { view: () => <p>Your name and picture.</p> }),
        route('/letters', { view: () => <p>What we may write to you about.</p> }),
        route('/payment', { view: () => <p>Your cards.</p> }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

## The way to this page

`state.matches` has every route from the outermost to the page itself. That is the trail:

```tsx live height=210
import { For, Show } from '@brishstack/js';
import { createRouter, Link, memory, Outlet, RouterView, route, useRouter } from '@brishstack/router';

const names: Record<string, (params: Record<string, string | undefined>) => string> = {
  '/': () => 'Shop',
  '/teas': () => 'Teas',
  '/teas/:id': ({ id }) => `Tea: ${id}`,
};

function Trail() {
  const router = useRouter();
  // An inner `/` has the path of its parent: one is enough.
  const steps = () => router.state.matches.filter(({ path }, at, all) => names[path] && path !== all[at + 1]?.path);
  return (
    <nav class="flex gap-2" aria-label="You are here">
      <For each={steps()}>
        {(match, at) => (
          <>
            <Show when={at() > 0}><span aria-hidden="true">/</span></Show>
            <Link to={match.path} params={match.params as Record<string, string>} class="underline aria-[current]:no-underline">
              {names[match.path]!(match.params)}
            </Link>
          </>
        )}
      </For>
    </nav>
  );
}

const router = createRouter({
  history: memory('/teas/assam'),
  routes: [
    route('/', {
      view: () => <div class="grid gap-4"><Trail /><Outlet /></div>,
      children: [
        route('/', { view: () => <p><Link to="/teas" class="underline">See the teas</Link></p> }),
        route('/teas', {
          children: [
            route('/', { view: () => <p><Link to="/teas/:id" params={{ id: 'assam' }} class="underline">Assam</Link></p> }),
            route('/:id', { view: () => <p>Strong and malty.</p> }),
          ],
        }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

## A bar while the next page loads

The old page stays until the new one is ready. A thin line tells people that their click has arrived:

```tsx live height=200
import { createRouter, Link, memory, Outlet, RouterView, route, useRouter } from '@brishstack/router';

const slow = () => new Promise((done) => setTimeout(done, 1500));

function Layout() {
  const router = useRouter();
  return (
    <div class="grid w-full max-w-md gap-4">
      <div class="h-1 overflow-hidden rounded-full bg-soft">
        <div
          class={`h-full bg-primary transition-[width] ${router.state.status === 'loading' ? 'w-11/12 duration-1000' : 'w-0 duration-0'}`}
        />
      </div>
      <nav class="flex gap-4 underline">
        <Link to="/">Home</Link>
        <Link to="/report">The slow report</Link>
      </nav>
      <Outlet />
    </div>
  );
}

const router = createRouter({
  history: memory('/'),
  pendingAfter: 5000, // no `pending` view before that
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: () => <p>Home</p> }),
        route('/report', { view: () => <p>Here is the report.</p>, load: slow }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

## Show the change after saving

The router loads, and your own code writes. After writing, load the page again:

```ts
async function rename(id: number, name: string) {
  const answer = await fetch(`/api/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  router.reload(); // the page stays until the new data is there
}
```

Did you make something new? Open it, and `load` gets it: `router.go('/orders/:id', { params: { id } })`.

## Another language while the app runs

Write each `title` as a function that takes its text from the words that are chosen. Then change the words, and call `reload()`: it asks for the titles again, and loads the data again, which a server may have in that language too. The page stays, and so does what someone has typed.

```tsx
import { signal } from '@brishstack/js';
import { createRouter, route, useRouter } from '@brishstack/router';

const en = { lang: 'en', teas: 'Teas', none: 'No such page', other: 'Deutsch' };
const de = { lang: 'de', teas: 'Tees', none: 'Diese Seite gibt es nicht', other: 'English' };
const [words, setWords] = signal(en);

export const router = createRouter({
  notFound: { view: () => <h1>{words().none}</h1>, title: () => words().none },
  routes: [route('/teas', { view: () => <h1>{words().teas}</h1>, title: () => words().teas })],
});

export function Language() {
  const router = useRouter();
  const change = () => {
    setWords(words() === en ? de : en);
    document.documentElement.lang = words().lang;
    router.reload();
  };
  return <button type="button" onClick={change}>{words().other}</button>;
}
```

The [staff room of the example shop](https://docs.brishstack.com/examples/admin/) does this, and turns the page around for Arabic.

## An address that has moved

```ts
import { redirect, route } from '@brishstack/router/core';

route('/shop/:id', {
  before: ({ params }) => {
    throw redirect('/teas/:id', { params: { id: params.id } });
  },
});
```

Old links go on working, and Back does not lead to the old address. On a [server](server.md#what-to-answer) it becomes a real redirect.

## A page for every wrong address, inside the frame

`notFound` of the router takes the place of everything. To keep the menu, add a last route inside the frame:

```tsx
import { notFound, route } from '@brishstack/router/core';

route('/', {
  view: Home, // your frame, with its menu and an Outlet
  children: [
    route('/orders', { view: Orders }),
    route('/*rest', { before: () => { throw notFound(); } }),
  ],
});
```

It is the weakest match, so every other route goes first.
