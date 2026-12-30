/** @jsxImportSource preact */
// Written by `npm run preact` from `docs/frameworks/first/react.tsx`. Change that one.
// The first app of the guide, and of the home page of the site. `npm run test:browser` runs it.
import { Link, Outlet, Route, Router, type ViewProps } from '@brishstack/router/preact';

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
const TeaPage = ({ params }: ViewProps<'/teas/:id'>) => <h1>A cup of {params.id}</h1>;

export const App = () => (
  <Router>
    <Route path="/" view={Layout}>
      <Route path="/" view={Home} title="Home" />
      <Route path="/teas/:id" view={TeaPage} title="A tea" />
    </Route>
  </Router>
);
