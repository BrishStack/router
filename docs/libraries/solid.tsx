/** @jsxImportSource @solidjs/web */
// The app of docs/solid.md. `npm run test:browser` runs it.
import { type ErrorProps, Link, Outlet, Route, Router, type ViewProps } from '@brishstack/router/solid';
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

const TeaPage = (props: ViewProps<'/teas/:id', Tea>) => (
  <>
    <h1>{props.data.name}</h1>
    <p>From {props.data.origin}</p>
  </>
);
const Failed = (props: ErrorProps) => (
  <>
    <h1>That did not work</h1>
    <button type="button" onClick={props.retry}>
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
