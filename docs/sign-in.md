# Sign-in and rights

A page for people who are signed in, a way back to it after signing in, and pages that only some may open.

```tsx live height=330
import { Show, signal } from '@brishstack/js';
import { createRouter, Link, memory, Outlet, redirect, RouterView, route, useRouter, type ViewProps } from '@brishstack/router';

const [user, setUser] = signal<{ name: string; rights: string[] } | undefined>(undefined);

function Layout() {
  const router = useRouter();
  const signOut = () => {
    setUser(undefined);
    router.reload(); // asks each `before` again
  };
  return (
    <div class="grid w-full max-w-md gap-4">
      <nav class="flex flex-wrap items-center gap-4">
        <Link to="/" class="underline">Home</Link>
        <Link to="/orders" class="underline">My orders</Link>
        <Show when={user()?.rights.includes('prices')}>
          <Link to="/prices" class="underline">Prices</Link>
        </Show>
        <Show when={user()}>
          <button type="button" class="btn btn-ghost btn-sm ms-auto" onClick={signOut}>Sign out</button>
        </Show>
      </nav>
      <div class="card gap-3 p-4">
        <Outlet />
      </div>
      <p class="font-mono text-sm text-quiet">{router.state.location.href}</p>
    </div>
  );
}

function SignIn(props: ViewProps<'/sign-in', unknown, { next: string }>) {
  const router = useRouter();
  const enter = (name: string, rights: string[]) => {
    setUser({ name, rights });
    router.visit(props.search.next, { replace: true });
  };
  return (
    <>
      <p class="font-semibold">Who are you?</p>
      <div class="flex gap-2">
        <button type="button" class="btn btn-primary" onClick={() => enter('Nadia', [])}>Nadia, a customer</button>
        <button type="button" class="btn btn-outline" onClick={() => enter('Jonas', ['prices'])}>Jonas, from the shop</button>
      </div>
    </>
  );
}

const router = createRouter({
  history: memory('/'),
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: () => <p>Welcome. Open your orders.</p> }),
        route('/sign-in', {
          view: SignIn,
          search: (q) => ({ next: q.get('next')?.match(/^\/(?![/\\])/) ? q.get('next')! : '/' }),
        }),
        // No path of its own: it only guards what is inside.
        route('/', {
          before: ({ location }) => {
            if (!user()) throw redirect('/sign-in', { search: { next: location.href } });
          },
          children: [
            route('/orders', { view: () => <p>{user()?.name}, you have two orders.</p> }),
            route('/prices', {
              before: () => {
                if (!user()?.rights.includes('prices')) throw redirect('/not-for-you');
              },
              view: () => <p>Assam: 14 €. Sencha: 16 €.</p>,
            }),
          ],
        }),
        route('/not-for-you', { view: () => <p>Only people from the shop can open this page.</p> }),
      ],
    }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

Press "My orders", sign in, and you are there. Then sign out: the page makes way at once.

The example keeps its address in memory, so that it leaves the address and the focus of this page alone. In your app, leave out `history` and `afterMove`.

## One guard for many pages

`before` runs before anything loads, on every move, parents first. So put the question on a parent, and every page inside is guarded, also those you add later:

```ts
import { redirect, route } from '@brishstack/router/core';

route('/', {
  before: ({ location }) => {
    if (!user) throw redirect('/sign-in', { search: { next: location.href } });
  },
  children: [route('/orders', { view: Orders }), route('/orders/:id', { view: Order })],
});
```

The page that sends someone on is not kept in the history. So Back does not lead to it and on again.

`before` may be `async`, for example to ask the server who is signed in. Ask once and keep the answer: it runs on every move, and the next page waits for it.

## Back to where they wanted to go

`location.href` is the whole address, with query and hash. The sign-in page opens it after signing in:

```ts
const next = new URLSearchParams(location.search).get('next') ?? '/';
try {
  router.visit(next, { replace: true });
} catch {
  router.go('/', { replace: true }); // an address outside your app
}
```

- **Use `visit`, not `window.location`.** The address stands in a link that anyone can send. `visit` throws for `//other.site` and `javascript:`, so nobody can send your people elsewhere through your own sign-in page. The example checks it in `search` instead: one `/` at the start, and no second one.
- `replace` takes the sign-in page out of the history. Back then leads to the page before it.

## Signing out

Forget the person, and then move:

- `router.go('/')` opens a page for everyone.
- `router.reload()` stays, and asks each `before` again. A guarded page then leads to the sign-in page.

Data that a page has loaded goes when the page goes. What you keep elsewhere, such as in a store, you must empty yourself.

## When the session ends meanwhile

The server then answers with 401. Turn that into the same redirect, at the one place that fetches:

```ts
import { type Location, redirect, route } from '@brishstack/router/core';

async function ask(path: string, { signal, location }: { signal: AbortSignal; location: Location }) {
  const answer = await fetch(path, { signal });
  if (answer.status === 401) throw redirect('/sign-in', { search: { next: location.href } });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}

route('/orders', { view: Orders, load: (context) => ask('/api/orders', context) });
```

`load` may throw a `redirect` too. Take `location` from what `load` gets: that is the page that opens, while `router.state` is still the page before.

## Only for some

| You want | Write in `before` |
| --- | --- |
| a page that says why | `throw redirect('/not-for-you')` |
| nobody to know that the page exists | `throw notFound()` |
| the page, but without a part of it | nothing: leave the part out in the view |

Show a link only to those who can use it, as "Prices" above. A link that leads to "not for you" helps nobody.

## The server decides

All this runs in the browser, and anyone can change what runs there. It spares people a page they cannot use. It protects nothing.

**Each API must check for itself** who asks, and what they may see or change. When the server draws your pages, `before` runs there too, but the API still needs its own check. [More about that](server.md#who-may-see-it).
