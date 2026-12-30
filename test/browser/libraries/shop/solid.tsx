/** @jsxImportSource @solidjs/web */
// The shop in Solid, compiled by Solid's own plugin.
import { hydrate, type JSX, render, renderToString } from '@solidjs/web';
import { createSignal, onCleanup, onSettled } from 'solid-js';
import {
  type ErrorProps,
  Link,
  memory,
  Outlet,
  Route,
  Router,
  RouterView,
  useRouter,
  type ViewProps,
} from '../../../../src/libraries/solid/index.js';
import type { Framework, ShopRouter } from './shop.js';

const Tall = (props: { title: string; children?: JSX.Element }) => (
  <div>
    <h1>{props.title}</h1>
    {props.children}
    <div style={{ height: '3000px' }} />
  </div>
);

export const solid: Framework = {
  views: (control) => ({
    Shell() {
      const router = useRouter();
      const [note, setNote] = createSignal('');
      return (
        <div>
          <nav aria-label="Pages">
            <Link to="/">Home</Link>{' '}
            <Link to="/teas/:id" params={{ id: 'mint' }}>
              Mint
            </Link>{' '}
            <Link to="/teas/:id" params={{ id: 'assam' }} search={{ page: 2 }} class="assam">
              Assam
            </Link>{' '}
            <Link to="/form">Form</Link>{' '}
            <Link to="/slow" onClick={(event) => event.preventDefault()}>
              Stopped
            </Link>
          </nav>
          <header>
            <label>
              Note <input value={note()} onInput={(event) => setNote(event.currentTarget.value)} />
            </label>
            <p id="status">{router.state.status}</p>
          </header>
          <main>
            <Outlet />
          </main>
        </div>
      );
    },
    Pending: () => <h1>One moment…</h1>,
    Failed: (props: ErrorProps) => (
      <div>
        <h1>That did not work</h1>
        <p id="why">{String(props.error)}</p>
        <button type="button" onClick={props.retry}>
          Try again
        </button>
      </div>
    ),
    Home: () => <Tall title="Home" />,
    Tea(props: ViewProps<'/teas/:id', { name: string }, { page: number }>) {
      const [cups, setCups] = createSignal(0);
      onSettled(() => void control.opened++);
      return (
        <Tall title={props.data.name}>
          <p id="tea">
            {props.params.id}, page {props.search.page}
          </p>
          <button type="button" onClick={() => setCups((n) => n + 1)}>
            {cups()} cups
          </button>
        </Tall>
      );
    },
    Slow: () => <h1>Slow</h1>,
    Good: () => <h1>Good again</h1>,
    Drawing() {
      if (control.cannotDraw) throw new Error('cannot draw');
      return <h1>Drawn</h1>;
    },
    Form() {
      const [text, setText] = createSignal('');
      onCleanup(
        useRouter().block(
          () => text() !== '',
          (to) => {
            control.asked.push(to.pathname);
            return control.leave;
          },
        ),
      );
      return (
        <div>
          <h1>Form</h1>
          <label>
            Address <input id="address" value={text()} onInput={(event) => setText(event.currentTarget.value)} />
          </label>
        </div>
      );
    },
    Missing: () => <h1>Not found</h1>,
  }),
  mount: (host, router) => render(() => <RouterView router={router} />, host),
  hydrate: (host, router) => hydrate(() => <RouterView router={router} />, host),
  tree: (host, views, load) => {
    const [isAdmin] = createSignal(false);
    return render(
      () => (
        <Router history={memory('/teas/mint')}>
          <Route path="/" view={views.Shell as () => null}>
            <Route path="/" view={views.Home as () => null} />
            <Route path="/teas/:id" search={() => ({ page: 1 })} load={load} view={views.Tea as () => null} />
            {isAdmin() && <Route path="/admin" view="admin" />}
            {['form', 'slow'].map((name) => (
              <Route path={`/${name}`} view={() => <h1>{name}</h1>} />
            ))}
          </Route>
        </Router>
      ),
      host,
    );
  },
  wrong: (host) =>
    void render(
      () => (
        <Router history={memory('/')}>
          <p>Hello</p>
        </Router>
      ),
      host,
    ),
};

/** On a server. Here, because this file is the one that Solid compiles. */
export const drawSolid = (router: ShopRouter) => renderToString(() => <RouterView router={router} />);
