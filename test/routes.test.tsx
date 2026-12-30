import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';
import { Link, memory, Outlet, Route, Router, route, useRouter } from '../src/libraries/brishstack/index.js';

let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
});
const settle = () => new Promise((done) => setTimeout(done));
let router: ReturnType<typeof useRouter>;
const Shell = () => {
  router = useRouter();
  return (
    <main>
      <Link to="/">Home</Link>
      <Outlet />
    </main>
  );
};
const open = (app: () => unknown) => {
  const host = document.body.appendChild(document.createElement('div'));
  stop = render(app as () => null, host);
  return host;
};

test('routes as components: nested, with data, params, a condition and a list', async () => {
  const [isAdmin, setAdmin] = signal(false);
  const host = open(() => (
    <Router history={memory('/teas/assam')} afterMove={false} notFound={{ view: 'nothing here' }}>
      <Route path="/" view={Shell}>
        <Route path="/" view="home" />
        <Route
          path="/teas/:id"
          load={async ({ params }) => ({ name: params.id.toUpperCase() })}
          title={(tea) => tea.name}
          view={(props) => (
            <h1>
              {props.data.name} {props.params.id}
            </h1>
          )}
        />
        {isAdmin() && <Route path="/admin" view="admin" />}
        {['a', 'b'].map((name) => (
          <Route path={`/${name}`} view={name} />
        ))}
        {/* biome-ignore lint/complexity/noUselessFragments: a group is what this tests. */}
        <>
          <Route path="/in-a-group" view="group" />
          {route('/object', { view: 'object' })}
        </>
      </Route>
    </Router>
  ));
  await settle();
  const main = host.querySelector('main');
  expect(host.querySelector('h1')!.textContent).toBe('ASSAM assam');
  expect(router.state.title).toBe('ASSAM');
  host.querySelector('a')!.click();
  await settle();
  expect(main!.textContent).toBe('Homehome');
  for (const [address, shown] of [
    ['/b', 'b'],
    ['/in-a-group', 'group'],
    ['/object', 'object'],
  ]) {
    router.visit(address!);
    await settle();
    expect(main!.textContent).toBe(`Home${shown}`);
  }
  expect(host.querySelector('main')).toBe(main);
  // Read once, when the app starts.
  setAdmin(true);
  router.visit('/admin');
  await settle();
  expect(host.textContent).toBe('nothing here');
});

test('an error view, and what is around it stays', async () => {
  const host = open(() => (
    <Router history={memory('/')} afterMove={false}>
      <Route path="/" view={Shell}>
        <Route
          path="/"
          load={() => Promise.reject(new Error('no answer'))}
          error={(props) => <p>{String(props.error)}</p>}
        />
      </Route>
    </Router>
  ));
  await settle();
  expect(host.querySelector('main p')!.textContent).toBe('Error: no answer');
});

test('it stops its router when it goes away', async () => {
  const history = memory('/');
  open(() => (
    <Router history={history} afterMove={false}>
      <Route path="/" view={Shell} />
      <Route path="/other" view="other" />
    </Router>
  ));
  await settle();
  router.visit('/other');
  await settle();
  const before = router.state;
  stop();
  history.move(-1);
  await settle();
  expect(router.state).toBe(before);
});

test('anything else inside, or a route without a path, says what is wrong', () => {
  expect(() =>
    open(() => (
      <Router history={memory('/')}>
        <p>Hello</p>
      </Router>
    )),
  ).toThrow('only <Route> can stand inside <Router> and <Route>');
  expect(() =>
    open(() => (
      <Router history={memory('/')}>
        <Route {...({} as { path: '/' })} />
      </Router>
    )),
  ).toThrow('a <Route> needs a `path`');
});
