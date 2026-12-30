# Routes as components

You can write the routes of an app as tags. They are the same routes, in another shape:

```tsx
import { Link, Outlet, Route, Router } from '@brishstack/router';
import { render } from '@brishstack/web';

const Layout = () => (
  <main>
    <Link to="/">Home</Link> <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
    <Outlet />
  </main>
);

const App = () => (
  <Router notFound={{ view: () => <h1>There is no such page</h1> }}>
    <Route path="/" view={Layout}>
      <Route path="/" view={Home} title="Home" />
      <Route
        path="/teas/:id"
        load={({ params }) => ({ name: params.id })}
        view={(props) => <h1>{props.data.name}</h1>}
      />
    </Route>
  </Router>
);

render(() => <App />, document.body);
```

Try it:

```tsx live height=240
import { Link, memory, Outlet, Route, Router } from '@brishstack/router';

const Layout = () => (
  <div class="grid w-full max-w-md gap-4">
    <nav class="flex gap-4">
      <Link to="/" class="underline aria-[current]:font-semibold aria-[current]:no-underline">Home</Link>
      <Link to="/teas/:id" params={{ id: 'assam' }} class="underline aria-[current]:font-semibold aria-[current]:no-underline">Assam</Link>
      <Link to="/teas/:id" params={{ id: 'sencha' }} class="underline aria-[current]:font-semibold aria-[current]:no-underline">Sencha</Link>
    </nav>
    <main class="card p-4">
      <Outlet />
    </main>
  </div>
);

export default () => (
  <Router history={memory('/')} afterMove={false}>
    <Route path="/" view={Layout}>
      <Route path="/" view={() => <p>Tea, sorted.</p>} />
      <Route path="/teas/:id" view={(props) => <p>A cup of {props.params.id}.</p>} />
    </Route>
  </Router>
);
```

In your app, leave out `history` and `afterMove`.

- `<Route>` takes what [`route()`](routes.md#options-of-a-route) takes. What stands inside it are its `children`.
- `<Router>` takes what `createRouter()` takes, without `routes`, and draws the page that is open. You need no `<RouterView>`.
- `useRouter()` gives the router inside the pages: `useRouter().go('/')`.
- The same tags work in [React](react.md), [Preact](preact.md), [Vue](vue.md), [Solid](solid.md) and [Svelte](svelte.md), and as `<bs-route>` in [Angular](angular.md).

## Tags or objects?

| | Tags | Objects |
| --- | --- | --- |
| Quick to read and write | yes | yes |
| TypeScript knows the params and the data of a view | yes | yes |
| TypeScript finds a wrong path in a `Link` | no | [yes](pages.md#checked-paths) |
| Pages that a server draws | no | [yes](server.md) |
| Code outside the pages can use the router | no | yes |

Begin with the one you like. Tags suit a small app. To change later, turn each tag into a `route()` with the same names.

You can also mix them: `{route('/about', { view: About })}` may stand between the tags.

## Good to know

- **The routes are read once**, when `<Router>` starts. `{isAdmin() && <Route … />}` looks at `isAdmin()` at that moment only. For pages that only some may open, use [`before`](sign-in.md).
- **Only routes can stand inside `<Router>` and `<Route>`.** A menu belongs in the `view` of an outer route.
- `<Router>` stops its router when it is taken off the page.
