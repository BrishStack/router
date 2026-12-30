# After a move

A browser that loads a page starts at its top, says its title and forgets the old focus. A router has to do that itself. `RouterView` does, and without BrishStack one function does:

```ts
import { afterMove } from '@brishstack/router/core';

const stop = afterMove(router);
router.subscribe(draw);
```

Call it before you subscribe the function that draws: it notes what has the focus while the old page is still there. A framework that draws a moment later, such as React, is [the other way round](any-framework.md#another-framework). The ready adapters do it right.

## What happens

On arriving at another page:

| | |
| --- | --- |
| Focus | goes to the `<h1>`, first one in `<main>`, or else to `<main>`. Not when someone has moved it since the click, or the page has set it itself |
| Title | `document.title` becomes the `title` of the route, or without one the title the document had at the start |
| Screen readers | hear the title, or else the `<h1>` |
| Scroll | goes to the top, or to the `#section`. With Back and Forward, to where the page was |

This example has a page of its own, so nothing is turned off. Scroll down in it and press the link at its end. The next page starts at the top, and its heading has the focus:

```tsx live=frame height=320
import { createRouter, Link, memory, RouterView, route } from '@brishstack/router';

const Page = (props: { name: string; to: '/' | '/garden'; link: string }) => (
  <main class="grid gap-6 p-6">
    <h1 class="text-2xl font-semibold focus:outline-2 focus:outline-offset-4 focus:outline-primary">{props.name}</h1>
    <p class="h-96">Scroll down …</p>
    <Link to={props.to} class="underline">{props.link}</Link>
  </main>
);

const router = createRouter({
  history: memory('/'),
  routes: [
    route('/', { view: () => <Page name="Teas" to="/garden" link="To the garden" />, title: 'Teas' }),
    route('/garden', { view: () => <Page name="The garden" to="/" link="To the teas" />, title: 'The garden' }),
  ],
});

export default () => <RouterView router={router} />;
```

- A change of only query values does not scroll, and the focus stays where it is. Only when what had the focus, or was clicked, is drawn anew and so is gone, the page gets the focus and is announced, as after a move. The title follows.
- A link to a `#section` of the same page scrolls there and takes the focus along, as in any page.
- The first page is left alone. It only gets its title, goes to its `#section`, and after a reload to where it was. When it has been scrolled already, which can happen with a page [from a server](server.md), it stays there.
- While a `pending` view shows, nothing is said. The page is announced when it is there.
- The same happens without a move when an error or `notFound` view takes the place of the page or makes way for it, and when what had the focus, or was clicked, is gone after `reload()`. So "Try again" that works takes the focus to the page.

So give every page one `<h1>`, and every route a `title`, or at least the outermost one: with a page from a server, "the title at the start" is that of the first page. The heading can get the focus, but it is not a control: `h1:focus { outline: none }` is fine.

## Changing it

```tsx
import { RouterView } from '@brishstack/router';

<RouterView router={router} afterMove={{ announce: (state) => `Opened ${state.title}` }} />;
<RouterView router={router} afterMove={{ focus: false, scroll: false }} />;
<RouterView router={router} afterMove={false} />;
```

`afterMove(router, options)` takes the same options. They are read once.

| Option | | Default |
| --- | --- | --- |
| `focus` | moves the focus | `true` |
| `title` | sets `document.title` | `true` |
| `announce` | tells screen readers; a function gives the text | `true` |
| `scroll` | moves the scroll, and sets `history.scrollRestoration` to `manual` until it stops | `true` |

## Limits

- It scrolls the window, not a box inside the page.
- It goes back to where a page was as soon as the page is drawn. Pictures without a size, and parts that load later, move it.
