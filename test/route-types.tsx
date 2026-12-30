// Checked by `npm run typecheck`, never run: what TypeScript knows inside `<Route>`.
import { Link, Route, type Router, type ViewProps } from '../src/libraries/brishstack/index.js';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;
// The names are also types, as they always were.
export type Mine = Router<{ '/': unknown }> | Route<'/'>;

const Tea = (_: ViewProps<'/teas/:id', { name: string }>) => null;
export const good = () => (
  <>
    <Route
      path="/teas/:id"
      search={(q) => ({ page: Number(q.get('page')) })}
      load={async ({ params, search, signal }) => {
        yes<Same<typeof params.id, string>>();
        yes<Same<typeof search, { page: number }>>();
        yes<Same<typeof signal, AbortSignal>>();
        return { name: params.id };
      }}
      title={(tea) => tea.name}
      view={(props) => {
        yes<Same<typeof props.data, { name: string }>>();
        yes<Same<typeof props.params.id, string>>();
        yes<Same<typeof props.search.page, number>>();
        return props.data.name;
      }}
    />
    <Route path="/teas/:id" load={() => ({ name: 'Assam' })} view={Tea} />
    <Route path="/plain" view="text" error={(props) => String(props.error)} />
    <Route path="/later" lazy={() => import('./later.js' as string)} />
    <Link to="/anything">Any path, while the app has not told its routes</Link>
  </>
);
export const wrong = () => (
  <>
    {/* @ts-expect-error a path starts with "/" */}
    <Route path="teas" />
    {/* @ts-expect-error `load` gives another name */}
    <Route path="/teas/:id" load={() => ({ title: 'Assam' })} view={Tea} />
    {/* @ts-expect-error no such data */}
    <Route path="/a" load={() => ({ a: 1 })} view={(props) => props.data.b} />
  </>
);
