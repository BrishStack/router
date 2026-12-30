/** @jsxImportSource preact */
// Written by `npm run preact` from `test/libraries/route-types.react.tsx`. Change that one.
// Checked by `npm run typecheck`, never run: what TypeScript knows inside `<Route>` in Preact.
import { Link, Route, Router, type ViewProps } from '../../src/libraries/preact/index.js';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

const Tea = (props: ViewProps<'/teas/:id', { name: string }>) => <h1>{props.data.name}</h1>;
export const good = () => (
  <Router notFound={{ view: () => <p>Nothing</p> }} afterMove={false}>
    <Route
      path="/teas/:id"
      search={(q) => ({ page: Number(q.get('page')) })}
      load={async ({ params, search }) => {
        yes<Same<typeof params.id, string>>();
        yes<Same<typeof search, { page: number }>>();
        return { name: params.id };
      }}
      title={(tea) => tea.name}
      view={(props) => {
        yes<Same<typeof props.data, { name: string }>>();
        yes<Same<typeof props.search.page, number>>();
        return <h1>{props.params.id}</h1>;
      }}
    />
    <Route path="/teas/:id" load={() => ({ name: 'Assam' })} view={Tea} />
    <Route path="/plain" view="text" error={(props) => <p>{String(props.error)}</p>} />
    <Link to="/anything" target="_blank">
      Any path, while the app has not told its routes
    </Link>
  </Router>
);
export const wrong = () => (
  <>
    {/* @ts-expect-error a path starts with "/" */}
    <Route path="teas" />
    {/* @ts-expect-error `load` gives another name */}
    <Route path="/teas/:id" load={() => ({ title: 'Assam' })} view={Tea} />
    {/* @ts-expect-error a link needs a path */}
    <Link>Nowhere</Link>
  </>
);
