# When something does not work

What people meet first, and then every message of the router with its reason.

## A reload shows "404" or "Not found"

The links work, but opening `/teas/assam` directly does not. Your server looks for a file with that name. It must send `index.html` for every address of the app:

| Server | Setting |
| --- | --- |
| nginx | `try_files $uri /index.html;` |
| Netlify | a file `_redirects` with `/* /index.html 200` |
| Cloudflare Pages | nothing, as long as there is no `404.html` |
| Vite, while you work | nothing: it does so already |
| only files, such as GitHub Pages | [`history: hash()`](moving.md#kinds-of-address) |

Is the app in a folder, such as `/app`? Say so with `base: '/app'`.

## A link loads the whole page

- In BrishStack, write `<Link to>` in place of `<a href>`. For links in other markup, call [`router.listen(document)`](moving.md#ordinary-links).
- No route has the address. The browser then asks the server. Look for a capital letter or a typing mistake.
- The link has `target` or `download`, or leads outside `base`. That is meant so.
- A handler of yours stopped the click before the router heard of it.

## The page is empty

- An outer route has a `view` without an [`Outlet`](pages.md). The inner page has no place then.
- No route has the address, and the router has no `notFound`. Give it one, and you see it.
- `load` still waits, and there is no `pending` view.

## The address changes, but the view does not

From `/teas/assam` to `/teas/sencha` the view stays, and only its props change. A view that reads `props.params.id` once at its top keeps the old one. Read it where you use it, or in a `memo`:

```tsx
import { memo } from '@brishstack/js';
import type { ViewProps } from '@brishstack/router';

function Tea(props: ViewProps<'/teas/:id'>) {
  const name = memo(() => props.params.id.toUpperCase()); // not: const { id } = props.params
  return <h1>{name()}</h1>;
}
```

## The old data is still there

A route keeps its data while its path, params and query values are the same. After a change on the server, call [`router.reload()`](loading.md#when-it-loads-again).

## It loads too often

A value of `search` that is new each time, such as a date with the time of now, makes the page another one at every move. Give back what the address says, and nothing else.

## TypeScript

- **`Link` takes any text.** With [tags](components.md#tags-or-objects) it always does. With objects, tell the package about your routes [once](pages.md#checked-paths).
- **`data` is `unknown` in a view.** Give `ViewProps` its second type: `ViewProps<'/teas/:id', Tea>`.
- **The data in `title` has no type.** Write `search`, then `load`, then `title`: TypeScript reads them in that order.
- **`Property 'params' is missing`.** The path has a `:part`. Give its value.

## Every message

What changes from case to case, such as a name, stands here as `…`.

### When the router is made

| Message | What to do |
| --- | --- |
| `the path "…" must start with a "/".` | write `/teas`, also for a route inside another |
| `the path "…" has an empty part.` | there is a `//` in it, or a `/` at its end |
| `the path "…" needs a name after the "…".` | a `:` or `*` stands alone: write `/:id`, `/*rest` |
| `the path "…" has "…" twice.` | two parts have one name, for example `/:id/x/:id` |
| `"…" must be the last part of "…".` | nothing can come after `*rest`: it takes everything |
| `"…" and "…" cannot be told apart.` | two routes match the same addresses, such as `/:id` and `/:name`. Keep one |
| `the base "…" must start with one "/".` | write `/app` |
| `memory() needs an address that starts with "/", and got "…".` | give the path, not a whole `https://…` |

### When a page opens

| Message | What to do |
| --- | --- |
| `there is no route "…".` | `go`, `href` and `Link` take the path as it is written in the routes, `/teas/:id`, and not `/teas/assam`. For an address, use `visit` |
| `the param "…" is missing.` | give it in `params` |
| `"…" cannot be used for the param "…".` | it is empty, `.` or `..`. With such a value the browser would open another page |
| `the search value "…" cannot be an object.` | the query holds texts, numbers, true and false, and lists of them |
| `the search value "…" of "…" must be plain JSON.` | `search` gave a `Set`, `Map` or `BigInt`. Give a list or a text |
| `"…" is not an address in this app.` | `visit` got one that leads elsewhere. For an address from a link, [catch it](sign-in.md#back-to-where-they-wanted-to-go) |
| `too many redirects, the last to "…".` | two pages send people to each other. Often the sign-in page stands behind its own guard |

### In components and on a server

| Message | What to do |
| --- | --- |
| `this must be used inside <RouterView>.` | `Link` and `useRouter` need a `RouterView` around them. Put the menu into the view of an outer route |
| `<Outlet> must be used inside <RouterView>.` | the same |
| `this must be used inside <bs-router-view>.` | the same in Angular: `bsLink`, `injectRouter()` and `<bs-outlet />` need `<bs-router>` or `<bs-router-view>` around them |
| ``a <Route> needs a `path`.`` | Write `path="/"` for a route that only holds others together |
| `only <Route> can stand inside <Router> and <Route>.` | Something else is among the [tags](components.md), such as a menu. Put it into the `view` of an outer route. In React, a component of yours that gives routes cannot stand there either |
| `a <Route> can stand only inside <Router> or another <Route>.` | A `<Route>` stands in a page, or without a `<Router>` around it |
| `the data of "…" cannot be sent: … is …, which JSON does not keep.` | a `load` gave something other than plain JSON. [What can be sent](server.md#the-data) |
