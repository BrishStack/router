# On a server

A server can send the page complete, with its data. It shows before any script runs, search engines can read it, and the browser goes on from there without loading the same data again.

The same routes work on both sides. A server only gives them the address, and sends what comes out:

```ts
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRouter, type History, memory, pageData, route } from '@brishstack/router/core';

const makeRouter = (options: { history?: History; data?: unknown }) =>
  createRouter({ ...options, routes: [route('/orders/:id', { view: Order, load: getOrder })] });

async function answer(request: IncomingMessage, response: ServerResponse) {
  // Programs can send anything here, such as `*` or `http://host/path`.
  if (!request.url?.startsWith('/')) return response.writeHead(400).end();
  try {
    const router = makeRouter({ history: memory(request.url) });
    response.on('close', router.stop);
    const { code, redirected, title, matches } = await router.ready();
    if (redirected !== undefined) return response.writeHead(302, { location: redirected }).end();

    const html = draw(matches); // yours; with BrishStack: renderToString, see below
    const page = `<!doctype html>
      <title>${escapeHtml(title ?? 'Shop')}</title>
      <div id="app">${html}</div>
      <script type="application/json" id="data">${pageData(router)}</script>
      <script type="module" src="/main.js"></script>`;
    response.writeHead(code, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Something went wrong.');
  }
}
```

Keep the `try`: in Node an error that nothing catches in an async function ends the whole server, for everybody. Drawing can throw, and so can `pageData`.

```ts
// main.js, in the browser
const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
```

Ask for the `script`: a view may have an element with the id `data` too, and it comes first.

**Make a new router for each request.** The router keeps the data of one person. One that is shared, or a value kept outside such as "who is signed in", shows one person the page of another. Give the request what it needs in `makeRouter`, for example the person from a cookie that you have checked.

`examples/shop` does all this with a small Node server: `npm run sample`.

## What to answer

| `state` | Is |
| --- | --- |
| `code` | `200`; `404` when the page is not there, also after `throw notFound()`; `500` when a part of it failed |
| `redirected` | where `redirect()` sent the first page: the whole address, with `base`. Otherwise `undefined` |
| `title` | plain text. Escape it before it goes into the page |

- Look at `redirected` first, and send no page with it. Sending the other page under the first address would give people a wrong address.
- Too many redirects, and one to a path that no route has, are a `500`.
- When a layout fails, the answer is `500`, also when the page inside it is not there.
- `code` is about loading. An error while a view draws is not in it, because the router does not draw.

## The data

`pageData(router)` gives what the page has loaded, as text for a `<script type="application/json">`. `</script>` in a text cannot end the script. Call it after `ready()`.

`createRouter({ data })` takes that text, or what `JSON.parse` makes of it. The first page then starts from it: `load` does not run, and no `pending` view shows. The page is there at once, unless a route has a `before` or comes with `lazy`. The router ignores the data when it does not belong to the page: another address, other params, query values or routes, or text that is damaged. Then the page loads as always.

The data must be plain JSON: texts, numbers, true, false, `null`, and lists and objects of these. JSON would change anything else without a word, so `pageData` throws, and names the route and the field:

```text
the data of "/orders/:id" cannot be sent: data.created is a Date, which JSON does not keep. Send a text: `date.toISOString()`.
```

That goes for `Date`, `Map`, `Set`, `BigInt`, `NaN`, `-0`, functions, objects and lists of a class, anything with a `toJSON` function, `undefined` inside an object or a list, and objects that contain themselves.

- **Everything in the data can be read in the source of the page**, also what no view shows. Let `load` give only what the page needs.
- Errors are never sent, because their text can hold secrets. The router says only that something failed, and the browser loads that part again. Your `error` view is drawn on the server too, so do not show the text of the error in it.
- A page with the data of one person must not be kept by a cache that others use: send `cache-control: private, no-store`.

## Who may see it

`before` runs on the server, and once more in the browser. In the browser it is a convenience: anyone can change what runs there. So **every API checks for itself** who asks and what they may see. A `before` that redirects protects the page, not the data behind it.

`before` in the browser may also decide otherwise than on the server. Then its answer counts, and the page makes way.

## When nobody waits any more

`router.stop()` ends the `signal` that `load` gets, so that `fetch` and databases can stop. After it, `ready()` never settles. To give up after some time:

```ts
const late = setTimeout(() => {
  router.stop();
  response.writeHead(503).end();
}, 10_000);
const state = await router.ready();
clearTimeout(late);
```

The router leaves no timer behind after `ready()` or `stop()`.

## With BrishStack

```tsx
// On the server
import { RouterView } from '@brishstack/router';
import { renderToString } from '@brishstack/web/server';

const html = renderToString(() => <RouterView router={router} />);
```

```tsx
// In the browser
import { RouterView } from '@brishstack/router';
import { hydrate } from '@brishstack/web/hydrate';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(() => <RouterView router={router} />, document.getElementById('app')!);
```

`hydrate` takes the page over instead of drawing it again. What someone typed or chose before the script came stays, and so do the focus and the scroll. Your app hears of it as an `input` and a `change` event, as if it was done just now: a filter that someone chose early is applied. On the first page nothing gets the focus, and nothing is announced.

- Wait for `ready()` first. Until then the page of the server shows, also while `lazy` code or a part that failed loads.
- `effect` and `onMount` do not run on the server. Anything that needs `window` belongs there.
- `Link` works without JavaScript too: it is a real link.
- A server cannot write the `value` of a `<select>`: mark the `<option>` as `selected`.
- Give a field that shows a query value, such as a filter, `autocomplete="off"`. After Back, browsers put old values into fields by themselves, and the field would then say something else than the address.
- A build for Cloudflare Workers must use the condition `workerd`. Wrangler does. With Vite, set `ssr: { target: 'webworker', resolve: { conditions: ['workerd'] } }`. Without it `Link` fails, because the build takes the part that is for browsers.
- In a test with a DOM, such as happy-dom or jsdom, `renderToString` leaves links out: there `Link` makes a real element. Test what a server sends in Node without a DOM.

## With another framework

The server above stays the same. Only these lines are other ones. Wait for `ready()` first, on both sides.

On the server:

```tsx tab=React check=no
import { memory, pageData, RouterView } from '@brishstack/router/react';
import { renderToString } from 'react-dom/server';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = renderToString(<RouterView router={router} />);
```

```tsx tab=Preact check=no
import { memory, pageData, RouterView } from '@brishstack/router/preact';
import { renderToString } from 'preact-render-to-string';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = renderToString(<RouterView router={router} />);
```

```ts tab=Vue check=no
import { memory, pageData, RouterView } from '@brishstack/router/vue';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = await renderToString(createSSRApp({ render: () => h(RouterView, { router }) }));
```

```tsx tab=Solid check=no
import { memory, pageData, RouterView } from '@brishstack/router/solid';
import { renderToString } from '@solidjs/web';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const html = renderToString(() => <RouterView router={router} />);
```

```ts tab=Svelte check=no
import { memory, pageData, RouterView } from '@brishstack/router/svelte';
import { render } from 'svelte/server';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const { body } = await render(RouterView, { props: { router } });
```

```ts tab=Angular check=no
import { memory, pageData, RouterView } from '@brishstack/router/angular';
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';

const router = makeRouter({ history: memory(request.url) });
await router.ready();
const providers = [provideServerRendering(), provideClientHydration(), { provide: ROUTER, useValue: router }];
const page = await renderApplication((context) => bootstrapApplication(App, { providers }, context), {
  document: '<app-root></app-root>',
  url: request.url,
});
```

In the browser:

```tsx tab=React check=no
import { RouterView } from '@brishstack/router/react';
import { hydrateRoot } from 'react-dom/client';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrateRoot(document.getElementById('app')!, <RouterView router={router} />);
```

```tsx tab=Preact check=no
import { RouterView } from '@brishstack/router/preact';
import { hydrate } from 'preact';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(<RouterView router={router} />, document.getElementById('app')!);
```

```ts tab=Vue check=no
import { RouterView } from '@brishstack/router/vue';
import { createSSRApp, h } from 'vue';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
createSSRApp({ render: () => h(RouterView, { router }) }).mount('#app');
```

```tsx tab=Solid check=no
import { RouterView } from '@brishstack/router/solid';
import { hydrate } from '@solidjs/web';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(() => <RouterView router={router} />, document.getElementById('app')!);
```

```ts tab=Svelte check=no
import { RouterView } from '@brishstack/router/svelte';
import { hydrate } from 'svelte';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
hydrate(RouterView, { target: document.getElementById('app')!, props: { router } });
```

```ts tab=Angular check=no
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';

const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
await router.ready();
await bootstrapApplication(App, { providers: [provideClientHydration(), { provide: ROUTER, useValue: router }] });
```

- Solid also needs its `generateHydrationScript()` in the `<head>`.
- In Angular, `ROUTER` is a token of yours: `new InjectionToken('router')`. `App` has `router = inject(ROUTER)`. Angular gives the whole page, so put the `data` script in the `document` that you give it.

## Limits

- `renderToString` sends the page in one piece, when everything has loaded. The router does not stream.
- `hash()` addresses never reach a server.
