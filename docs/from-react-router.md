# Coming from React Router

Routes, loaders and redirects work much the same. The names differ, paths are whole paths that TypeScript knows, and there are no actions. The left side has the names of React Router 8 with `createBrowserRouter`.

Is your app staying with React? So does [the router](react.md): import from `@brishstack/router/react`. Do you write `<Routes>` and `<Route element>`? [Routes as components](components.md) look much the same.

## The same small app

```tsx react-router.tsx check=no
const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: Home },
      { path: 'teas/:id', loader: ({ params, request }) => getTea(params.id, request.signal), Component: Tea, ErrorBoundary: Failed },
    ],
  },
]);

function Tea() {
  const tea = useLoaderData();
  return <h1>{tea.name}</h1>;
}
```

```tsx
import { createRouter, type ErrorProps, Outlet, route, type ViewProps } from '@brishstack/router';

declare function getTea(id: string, signal: AbortSignal): Promise<{ name: string }>;
const Layout = () => <main><Outlet /></main>;
const Failed = (props: ErrorProps) => <button type="button" onClick={props.retry}>Try again</button>;
const Tea = (props: ViewProps<'/teas/:id', { name: string }>) => <h1>{props.data.name}</h1>;

const router = createRouter({
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: Home }),
        route('/teas/:id', { load: ({ params, signal }) => getTea(params.id, signal), view: Tea, error: Failed }),
      ],
    }),
  ],
});
```

## Routes

| React Router | Here |
| --- | --- |
| `createBrowserRouter`, `createHashRouter`, `createMemoryRouter` | `createRouter`, with `history: browser()`, `hash()` or `memory()` |
| `<RouterProvider router={router} />` | `<RouterView router={router} />` |
| `{ path: 'teas', Component, children }` | `route('/teas', { view, children })` |
| `index: true` | an inner `route('/')` |
| a route without a path, for a layout | `route('/', { view, children })` |
| `path: '*'` and `params['*']` | `route('/*rest')` and `params.rest`: you give it a name |
| `:lang?` | the same |
| `edit?`, a fixed part that may be missing | two routes |
| `lazy` | `lazy`: the file brings `view`, `load`, `title` and `error` |
| `basename` | `base` |

## Data

| React Router | Here |
| --- | --- |
| `loader({ params, request })` | `load({ params, search, signal })` |
| `useLoaderData()` | `props.data` of the view |
| `useParams()` | `props.params` |
| `useSearchParams()` | `search` of the route turns the text into values, and the view has `props.search` |
| `useRouteError()`, `ErrorBoundary` | `props.error` of the `error` view |
| `useRevalidator().revalidate()` | `router.reload()`, or `props.retry` in an `error` view |
| `throw redirect('/sign-in')` | the same |
| `throw data('…', { status: 404 })` | `throw notFound()` |
| `middleware` | `before`, without a `next` |
| `useMatches()` | `router.state.matches` |
| `action`, `<Form>`, `useSubmit`, `useFetcher` | nothing: [save, and call `reload()`](recipes.md#show-the-change-after-saving) |

## Moving

| React Router | Here |
| --- | --- |
| `<Link to={`/teas/${id}`}>` | `<Link to="/teas/:id" params={{ id }}>` |
| `<NavLink>` | `Link`: it has [`aria-current` and `data-active`](pages.md#link) |
| `useNavigate()` | `const router = useRouter()`, then `router.go('/teas')` |
| `navigate(-1)` | `router.back()` |
| `navigate(address)` with an address from outside | `router.visit(address)` |
| `<Navigate to="/x" />` | `throw redirect('/x')` in `before` |
| `useLocation()` | `router.state.location` |
| `useNavigation().state` | `router.state.status`: `idle` or `loading` |
| `useBlocker` | [`router.block()`](moving.md#unsaved-work) |
| `<ScrollRestoration />` | nothing to do: [it is part of `RouterView`](after-a-move.md) |

## What is different

- **Paths start with `/`, also inner ones.** They still go on from their parent: `/:id` inside `/teas` is `/teas/:id`.
- **A link names the route, not the address.** You write `/teas/:id` and give the `id`, so TypeScript finds a wrong link, and the value is encoded for you.
- **No relative links.** There is no `to=".."`. Write the whole path.
- **Capital letters count.** `/Teas` is not `/teas`. React Router takes both unless you say `caseSensitive`.
- **Less loads again.** A change in the query loads only the routes whose own values changed. In React Router every loader runs then, unless `shouldRevalidate` says no.
- **Props in place of hooks.** A view gets `data`, `params` and `search`. In BrishStack they are live, so read them as `props.data`, where you use them.
- **Focus and title come along.** After a move the heading gets the focus, screen readers hear the title, and `title` of the route is in the tab.

## What is not here

Actions and forms, routes made from the names of files, streaming, `<Await>`, view transitions, and pages drawn while building. If your app lives on these, stay.
