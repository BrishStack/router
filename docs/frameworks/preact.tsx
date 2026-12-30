/** @jsxImportSource preact */
// Written by `npm run preact` from `docs/frameworks/react.tsx`. Change that one.
// The app of docs/preact.md. `npm run test:browser` runs it.
import { type ErrorProps, Link, Outlet, Route, Router, type ViewProps } from '@brishstack/router/preact';
import { getTea, type Tea } from './tea.js';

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

const TeaPage = ({ data }: ViewProps<'/teas/:id', Tea>) => (
  <>
    <h1>{data.name}</h1>
    <p>From {data.origin}</p>
  </>
);
const Failed = ({ retry }: ErrorProps) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={retry}>
      Try again
    </button>
  </>
);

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
