# Solid

Pages, links and data for a Solid app. You write the pages as Solid components, and the routes as tags.

## 1. Install

In your Solid app:

```sh tab=npm
npm install @brishstack/router
```

```sh tab=pnpm
pnpm add @brishstack/router
```

```sh tab=yarn
yarn add @brishstack/router
```

```sh tab=bun
bun add @brishstack/router
```

It needs Solid 2, with `solid-js` and `@solidjs/web`, and brings nothing else along.

## 2. Make two pages

This is a whole app. Copy it, and press the links:

```tsx App.tsx from=frameworks/first/solid.tsx check=no
import { Link, Outlet, Route, Router, type ViewProps } from '@brishstack/router/solid';

// Around every page. The page that is open stands where <Outlet /> is.
const Layout = () => (
  <>
    <nav>
      <Link to="/">Home</Link>{' '}
      <Link to="/teas/:id" params={{ id: 'assam' }}>
        Assam
      </Link>
    </nav>
    <Outlet />
  </>
);
const Home = () => <h1>Tea, sorted</h1>;
const TeaPage = (props: ViewProps<'/teas/:id'>) => <h1>A cup of {props.params.id}</h1>;

export const App = () => (
  <Router>
    <Route path="/" view={Layout}>
      <Route path="/" view={Home} title="Home" />
      <Route path="/teas/:id" view={TeaPage} title="A tea" />
    </Route>
  </Router>
);
```

```tsx main.tsx check=no
import { render } from '@solidjs/web';
import { App } from './App';

render(() => <App />, document.getElementById('root')!);
```

The address changes, Back works, and the page is not loaded again.

| Tag | Does |
| --- | --- |
| `<Router>` | holds the routes, and draws the page that is open |
| `<Route>` | says which address shows which component. A route inside another one shows inside its page |
| `<Outlet>` | the place for the page inside, here in `Layout` |
| `<Link>` | goes to a page. `:id` in the path is a part that changes, and `params` fills it in |

## 3. Load data before a page shows

Give the route a `load`. The page opens when the data is there. When loading fails, the `error` page shows:

```tsx tab=App App.tsx from=frameworks/solid.tsx mark=2,7-8 check=no
export const App = () => (
  <Router error={Failed} notFound={{ view: () => <h1>There is no such page</h1> }}>
    <Route path="/" view={Layout}>
      <Route path="/" view={Home} title="Home" />
      <Route
        path="/teas/:id"
        load={({ params, signal }) => getTea(params.id, signal)}
        title={(tea) => tea.name}
        view={TeaPage}
      />
    </Route>
  </Router>
);
```

```tsx tab=TeaPage App.tsx from=frameworks/solid.tsx check=no
const TeaPage = (props: ViewProps<'/teas/:id', Tea>) => (
  <>
    <h1>{props.data.name}</h1>
    <p>From {props.data.origin}</p>
  </>
);
```

```tsx tab=Failed App.tsx from=frameworks/solid.tsx check=no
const Failed = (props: ErrorProps) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={props.retry}>
      Try again
    </button>
  </>
);
```

```ts tab=tea.ts src/tea.ts from=frameworks/tea.ts check=no
export type Tea = { name: string; origin: string };

export async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}
```

Import what is new at the top of `App.tsx`: `ErrorProps` from the router, and `getTea` and `Tea` from `./tea`. `getTea` stands for your own `fetch`. Without a server for it you see the `Failed` page, and that is right.

- What `load` gives is the `data` of the page.
- `retry` loads again.
- `notFound` shows for an address that no route has.

[More about loading](loading.md)

## How do I …

In a component, `const router = useRouter()`. Its `state` is live in JSX, a memo or an effect. Then:

| I want to | Write |
| --- | --- |
| open a page from my code | `router.go('/teas/:id', { params: { id: 'assam' } })` |
| go back | `router.back()` |
| show which link is open | CSS: `nav a[aria-current] { font-weight: bold }` |
| show that a page is loading | `router.state.status === 'loading'` |
| read `?sort=price` | `<Route search={(query) => ({ sort: query.get('sort') })} … />`. The page then gets `search.sort` |
| load the code of a page later | `<Route path="/reports" lazy={() => import('./Reports')} />`. The file has `export const view = Reports` |
| ask before unsaved work is lost | `onCleanup(router.block(() => changed()))`. [Unsaved work](moving.md#unsaved-work) |
| open a page only after sign-in | [`before`](sign-in.md) |
| draw pages on a server | [On a server](server.md#with-another-framework) |

Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<Router afterMove={false}>` turns them off.

## Find wrong links while you type

Write the same routes as objects, in a file of their own. TypeScript then knows every path, and code outside the pages can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/solid';

export const router = createRouter({
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: Home, title: 'Home' }),
        route('/teas/:id', { view: TeaPage, title: 'A tea' }),
      ],
    }),
  ],
});

// Tells `Link` and `useRouter` about these routes.
declare module '@brishstack/router/solid' {
  interface Register {
    router: typeof router;
  }
}
```

Draw `<RouterView router={router} />` in place of `<Router>`. The pages stay as they are. [Tags or objects?](components.md#tags-or-objects)

## Good to know

- Do not take `props` apart, as everywhere in Solid: write `props.data.name`.
- Inside `<Router>` only `<Route>` and `<>` can stand.
- For data that may come after the page, use Solid's own async memos.
