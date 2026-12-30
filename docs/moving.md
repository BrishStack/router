# Moving and addresses

The router opens a page from your code or from a link, and can ask before someone leaves one.

```ts
router.go('/orders/:id', { params: { id: 42 }, search: { page: 2 }, hash: 'items' });
router.go('/orders', { replace: true });
router.back();

const next = new URLSearchParams(location.search).get('next');
router.visit(next ?? '/');
```

```tsx live height=230
import { createRouter, memory, RouterView, route, useRouter, type ViewProps } from '@brishstack/router';

function Order(props: ViewProps<'/orders/:id', unknown, { page: number }>) {
  const router = useRouter();
  const next = () =>
    router.go('/orders/:id', { params: { id: Number(props.params.id) + 1 }, search: { page: props.search.page } });
  return (
    <div class="grid w-full max-w-md gap-4">
      <p class="font-mono text-sm text-quiet">{router.state.location.href}</p>
      <p class="text-xl font-semibold">Order {props.params.id}</p>
      <div class="flex gap-2">
        <button type="button" class="btn btn-outline" disabled={router.state.position === 0} onClick={() => router.back()}>Back</button>
        <button type="button" class="btn btn-primary" onClick={next}>Next order</button>
      </div>
    </div>
  );
}

const router = createRouter({
  history: memory('/orders/42?page=2'),
  routes: [route('/orders/:id', { view: Order, search: (q) => ({ page: Number(q.get('page') ?? 1) }) })],
});

export default () => <RouterView router={router} afterMove={false} />;
```

The examples here keep their address in memory, so that they leave the address and the focus of this page alone. In your app, leave out `history` and `afterMove`.

| | Does |
| --- | --- |
| `go(path, …)` | opens a path as it is written in the routes; TypeScript checks it |
| `href(path, …)` | gives its address, for a link |
| `visit(address)` | opens a whole address, `base` included; it throws for one outside the app |
| `back()` | goes back |
| `preload(path, …)` | gets a page ready, [see here](loading.md#before-it-is-needed) |
| `reload()` | loads everything on this page again |
| `ready()` | a promise of the state, once nothing is loading |
| `block(when, ask)` | keeps people on a page, [see below](#unsaved-work) |
| `listen(element)` | has ordinary links open their pages, [see below](#ordinary-links) |
| `state` | what is open: `status`, `location`, `matches`, `params`, `search` and `title`; `next`, the address that is on its way while the old page still shows; `position`, its place in the history, and `fresh`, which is false after Back, Forward and a reload; `code`, which is 200, 404 when the page is not there or 500 when a part of it failed; and `redirected`, [for a server](server.md#what-to-answer) |
| `subscribe(fn)` | runs `fn` with the new state after each change; it returns a stop function |

- Params are encoded for you. An empty one, `.` and `..` are refused: a browser would open another page.
- `visit()` is safe with an address from a link: `//other.site` and `javascript:` throw.
- `state` is a new object after each move, so React's `useSyncExternalStore` and others like it can use it as it is.

## Ordinary links

```ts
const stop = router.listen(document.body);
```

A plain click on an `<a href>` inside the element now opens the page without a page load. In BrishStack, [`Link`](pages.md#link) does this by itself; `listen` is for links in other markup, such as a text from an editor, and for [a plain page or another framework](any-framework.md).

The browser keeps every other click: with Ctrl, Shift, Alt, Cmd or the middle button; on a link with `target` or `download`, to another site, outside `base`, or to an address that no route has; and one that your own code stopped with `preventDefault()` or `stopPropagation()`. It listens on the window, so handlers on the page go first. It leaves links in text that is being edited alone. It also keeps links to a `#section` of the same page, because it scrolls there by itself.

With `hash()` it takes links such as `#/orders/42`. Do not use a plain `#section` there: the router reads it as an address.

What to do about focus, title and scroll: [after a move](after-a-move.md).

## Unsaved work

```ts
const unblock = router.block(
  () => form.changed,
  (to) => myDialog(`Leave without saving, and open ${to.pathname}?`),
);
```

Change the note, then press Teas:

```tsx live height=260
import { onCleanup, Show, signal } from '@brishstack/js';
import { createRouter, Link, memory, RouterView, route, useRouter } from '@brishstack/router';

function Note() {
  const router = useRouter();
  const [text, setText] = signal('Two bags of Assam');
  const [saved, setSaved] = signal(text());
  const [answer, setAnswer] = signal<((leave: boolean) => void) | undefined>(undefined);

  onCleanup(
    router.block(
      () => text() !== saved(),
      () => new Promise<boolean>((done) => setAnswer(() => done)),
    ),
  );
  const say = (leave: boolean) => {
    answer()?.(leave);
    setAnswer(undefined);
  };

  return (
    <div class="grid w-full max-w-md gap-4">
      <Link to="/teas" class="underline">Teas</Link>
      <label class="label grid gap-1.5">
        Note
        <input class="input" value={text()} onInput={(event) => setText(event.currentTarget.value)} />
      </label>
      <Show when={answer()} fallback={<button type="button" class="btn btn-primary" onClick={() => setSaved(text())}>Save</button>}>
        <div class="flex flex-wrap items-center gap-2" role="alert">
          Leave without saving?
          <button type="button" class="btn btn-primary btn-sm" onClick={() => say(false)}>Stay</button>
          <button type="button" class="btn btn-outline btn-sm" onClick={() => say(true)}>Leave</button>
        </div>
      </Show>
    </div>
  );
}

const router = createRouter({
  history: memory('/note'),
  routes: [
    route('/note', { view: Note }),
    route('/teas', { view: () => <p>The teas. <Link to="/note" class="underline">Back to the note</Link></p> }),
  ],
});

export default () => <RouterView router={router} afterMove={false} />;
```

`onCleanup` stops the question when the page is gone. While the first function says true, every move to another page asks the second one, Back included. It gives true to leave, or a promise of it. Without a second function people stay. A change of only the query or the hash does not ask, and neither does going from one address that no route has to another.

It asks when a move begins, and again just before the next page shows when someone typed after that. A yes to the first question is enough for the whole move.

The question can be asked again while it is still open, for example when someone presses Back twice, and a change of the query ends it. Then only the last answer counts, so close the first dialog, or give the same promise for both. `router.stop()` ends an open question.

After Back, the router first returns to the page and then asks. A `go()` in that moment waits for it. In rare cases the browser cannot find that place again, such as after a reload and then a `location.replace()` of your own. Then the question comes after 5 seconds, and the page gets a new place in the history. When the form is saved during those seconds, the router does not ask, and goes on to where Back wanted to go.

When the tab closes or the page reloads, the browser asks with its own words. No site can change those, and some browsers only ask after the page was used.

## Kinds of address

| | Address | For |
| --- | --- | --- |
| `browser()` | `/orders/42` | most apps; the server must send the same page for each address |
| `hash()` | `/index.html#/orders/42` | a server that only has files |
| `memory('/orders')` | none that shows | tests, and [rendering on a server](server.md) |

```ts
import { createRouter, hash } from '@brishstack/router/core';

createRouter({ routes, history: hash() });
```
